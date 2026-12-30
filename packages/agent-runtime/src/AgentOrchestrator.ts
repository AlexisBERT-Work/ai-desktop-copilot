import type {
  AgentConfig,
  AgentStep,
  ToolCall,
  GrantScope,
  PermissionConfig,
  OllamaMessage,
  StreamChunk,
  ToolResult,
} from '@catdesk/shared-types';
import type { OllamaClient } from './llm/OllamaClient';
import type { ToolRegistry } from './ToolRegistry';
import type { PermissionEngine } from './permissions/PermissionEngine';
import type { ContextManager } from './ContextManager';
import type { AuditLogger } from './AuditLogger';
import { resolveModel } from './llm/ModelRouter';
import {
  recoverToolCalls,
  looksLikeToolCallStart,
  looksLikePreamble,
} from './llm/recoverToolCalls';
import { coreTools, selectTools } from './llm/selectTools';
import type { Planner } from './llm/Planner';
import type { ActivityTracker } from './ActivityTracker';
import type { IdleUnloader } from './llm/IdleUnloader';
import type { LlmScheduler } from './llm/LlmScheduler';
import type { FactExtractor } from './memory/FactExtractor';
import type { Compactor } from './memory/Compactor';
import type { SemanticCache } from './memory/SemanticCache';
import type { PlaybookStore } from './playbook/PlaybookStore';
import { approachSignature } from './playbook/PlaybookStore';
import { classifyTask, type TaskType } from './playbook/classifyTask';
import { sanitizeToolOutput } from './security/sanitizeToolOutput';
import {
  cleanInvisible,
  createToolDataCleaner,
  totalRemoved,
  type InvisibleCounts,
} from './security/invisibleChars';
import {
  claimCorrection,
  claimNotice,
  EMPTY_ANSWER_CORRECTION,
  EMPTY_ANSWER_MESSAGE,
  findUnbackedClaim,
  isEmptyAnswer,
  type ToolOutcome,
} from './checks/claimCheck';
import { figuresNotice, findUnsourcedFigures, SOURCE_TOOLS } from './checks/numberCheck';
import { findUnsourcedQuotes, quotesNotice } from './checks/quoteCheck';
import {
  contextUsage,
  messagesTokens,
  overflowNotice,
  textTokens,
  toolOutputBudget,
} from './llm/contextBudget';
import { fitToBudget } from './llm/fitToBudget';
import { looksGarbled } from './lib/readableText';
import { createLogger } from './logger';
import { CONFIG } from './config';
import { buildSystemPrompt, buildTurnContext, withTurnContext } from './prompts/systemPrompt';
import { complete } from './llm/completion';
import {
  buildTransformPrompt,
  cleanTransformOutput,
  transformMaxTokens,
  validateTransformRequest,
  type TransformResult,
} from './selection/transform';

const log = createLogger('agent:orchestrator');

/** Journalise ce que le nettoyage a retiré (rien n'est bloqué). Muet si rien. */
function logInvisible(
  runId: string,
  source: string,
  removed: InvisibleCounts,
  keptVerbatim = 0,
): void {
  if (totalRemoved(removed) === 0 && keptVerbatim === 0) return;
  log.warn('Invisible characters removed', { runId, source, removed, keptVerbatim });
}

/**
 * Ajoute au résultat ce que le masquage des données personnelles a fait, pour
 * que le modèle puisse le dire à l'utilisateur. Un échec reste tel quel.
 */
function withOutboundNotice(result: ToolResult, notice: string | undefined): ToolResult {
  if (notice === undefined || !result.success) return result;
  const data = result.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ...result, data: { result: data, personalData: notice } };
  }
  const record = data as Record<string, unknown>;
  // L'outil a pu dire lui-même ce qu'il a masqué dans ce qu'il a construit.
  const own = record['personalData'];
  const personalData = typeof own === 'string' ? `${own} ${notice}` : notice;
  return { ...result, data: { ...record, personalData } };
}

// Avec ~50 outils exposés, le prompt (schémas + system + historique) dépasse
// largement 4096 tokens. Sans une fenêtre assez grande, Ollama tronque le
// contexte : le modèle perd les définitions d'outils et le system prompt, puis
// déraille (réponses hors-sujet, en anglais, JSON recraché) et part en
// génération interminable. On élargit donc num_ctx et on borne num_predict.
const NUM_CTX = CONFIG.numCtx;
const MAX_TOKENS = CONFIG.maxTokens;
/** Place gardée pour le mot qui accompagne une sortie réduite (fitForModel). */
const FIT_NOTICE_TOKENS = 90;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
// Max number of tools sent to the model per call. ~50 tools ≈ several thousand
// prompt tokens → slow prompt eval on local models. We send only the relevant
// subset (see selectTools). Set to 0 to disable the filter and send all.
const TOOL_LIMIT = CONFIG.toolLimit;
const DEFAULT_MAX_ITERATIONS = 10;
/**
 * Un préchauffage demandé par l'UI est ignoré si le modèle a servi depuis moins
 * que ça : il est chaud, et le cache contient déjà mieux (la vraie conversation).
 */
const WARMUP_SKIP_IF_ACTIVE_WITHIN_MS = 60_000;

/**
 * Dépendances de l'orchestrateur. Les cinq premières sont requises ; les
 * suivantes activent chacune une technique optionnelle (voir
 * CATDESK-CONCEPTS-AVANCES) et peuvent manquer sans rien casser.
 */
export interface OrchestratorDeps {
  llm: OllamaClient;
  tools: ToolRegistry;
  permissions: PermissionEngine;
  context: ContextManager;
  audit: AuditLogger;
  /**
   * Modèle léger : s'il est fourni, l'orchestrateur peut rétrograder vers lui
   * pour les tâches triviales. Sinon, le modèle de la requête est utilisé tel quel.
   */
  smallModel?: string | undefined;
  /** Planificateur (utilisé seulement si `config.usePlanning`). */
  planner?: Planner | undefined;
  /** Suivi d'activité (alimente la détection de spirale). */
  activity?: ActivityTracker | undefined;
  /** Mode passif : garde le modèle chaud pendant un run, le décharge après. */
  idleUnloader?: IdleUnloader | undefined;
  /** Extraction de faits durables après une réponse (mémoire warm, §3). */
  factExtractor?: FactExtractor | undefined;
  /** Compaction de l'historique ancien en résumé glissant (§2A). */
  compactor?: Compactor | undefined;
  /** Mémoire de stratégie : approche gagnante par type de tâche (§8). */
  playbook?: PlaybookStore | undefined;
  /** Cache sémantique des réponses aux questions autonomes (§E). */
  cache?: SemanticCache | undefined;
  /**
   * Priorité GPU : les runs passent devant le travail de fond, qui attend le
   * calme et cède la place (voir LlmScheduler). Sans lui, tout part tout de suite.
   */
  scheduler?: LlmScheduler | undefined;
}

/**
 * Arguments d'un tool call tels qu'émis par le modèle : objet, ou chaîne JSON
 * — éventuellement invalide (un modèle local tronque volontiers son JSON). Un
 * argument illisible devient `{}` : la validation zod de l'outil renverra au
 * LLM une erreur actionnable, au lieu de faire tomber tout le run.
 */
export function parseToolArgs(raw: string | Record<string, unknown>): Record<string, unknown> {
  if (typeof raw !== 'string') return raw;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class AgentOrchestrator {
  /** Runs en cours (sous-agents compris) : un préchauffage ne doit pas s'y intercaler. */
  private activeRuns = 0;
  /** Dernière utilisation du modèle de chat au premier plan (run ou préchauffage). */
  private lastForegroundUse = 0;
  /** Modèle du dernier run : celui que le re-préchauffage du cache doit servir. */
  private lastModel: string | undefined;
  /** Conversation du dernier run ou préchauffage : celle que le re-préchauffage relit. */
  private lastConversationId: string | undefined;
  /** Outils envoyés au dernier tour de chaque conversation (voir `toolsForTurn`). */
  private readonly turnTools = new Map<string, string[]>();

  constructor(private readonly deps: OrchestratorDeps) {}

  /** Décide du modèle effectif selon le mode (auto/light/code). */
  private pickModel(input: string, usesTools: boolean, config: AgentConfig): string {
    const light = config.lightModel ?? this.deps.smallModel;
    const decision = resolveModel({
      mode: config.modelMode ?? 'auto',
      requested: config.model,
      ...(light ? { light } : {}),
      ...(config.codeModel ? { code: config.codeModel } : {}),
      input,
      usesTools,
    });
    if (decision.model !== config.model) {
      log.info('Model selection', {
        mode: config.modelMode ?? 'auto',
        model: decision.model,
        reason: decision.reason,
      });
    }
    return decision.model;
  }

  /**
   * Outils du tour, STABLES au fil d'une conversation. Les schémas d'outils
   * suivent le prompt système en tête de requête : si la liste change, Ollama
   * relit tout ce qui suit (outils + historique). On garde donc la liste du
   * tour précédent quand la nouvelle sélection n'y ajoute rien, et on ajoute
   * les nouveaux outils EN FIN de liste quand il reste de la place ; sinon,
   * nouvelle sélection.
   */
  private toolsForTurn<T extends { name: string; description: string; category: string }>(
    conversationId: string,
    enabledTools: T[],
    input: string,
  ): T[] {
    const selected = selectTools(enabledTools, input, TOOL_LIMIT).map(t => t.name);
    const previous = this.turnTools.get(conversationId);
    let names = selected;
    if (previous) {
      const added = selected.filter(n => !previous.includes(n));
      if (added.length === 0) names = previous;
      else if (TOOL_LIMIT <= 0 || previous.length + added.length <= TOOL_LIMIT) {
        names = [...previous, ...added];
      }
    }
    this.turnTools.delete(conversationId); // ré-insertion : la plus récente en dernier
    this.turnTools.set(conversationId, names);
    if (this.turnTools.size > 100) {
      const oldest = this.turnTools.keys().next().value;
      if (oldest !== undefined) this.turnTools.delete(oldest);
    }
    const byName = new Map(enabledTools.map(t => [t.name, t]));
    return names.flatMap(n => byName.get(n) ?? []);
  }

  updatePermissions(config: Partial<PermissionConfig>): void {
    this.deps.permissions.updateConfig(config);
  }

  /**
   * Réponse de l'utilisateur à une demande de confirmation (dialogue de
   * permission). Débloque le `requestUserConfirmation()` en attente — sans
   * cela, tout outil à risque `high` reste bloqué jusqu'à son délai.
   */
  resolvePermission(requestId: string, granted: boolean, scope?: GrantScope): void {
    this.deps.permissions.resolvePermissionRequest(requestId, granted, scope);
  }

  /**
   * Exécute un run. Ne lève jamais vers l'appelant : une erreur inattendue
   * devient une étape `error` (code INTERNAL) et le run est audité comme tel —
   * sinon l'UI, qui n'attend que des étapes, resterait en « réfléchit… ».
   */
  async *process(
    rawInput: string,
    conversationId: string,
    config: AgentConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentStep> {
    const runId = crypto.randomUUID();
    log.info('Run started', { runId, conversationId, model: config.model });
    // Un texte collé peut porter une consigne invisible (bloc Tags) : on la
    // retire avant tout, cache, historique et mémoire compris.
    const cleaned = cleanInvisible(rawInput);
    logInvisible(runId, 'user_input', cleaned.removed);
    const input = cleaned.text;
    this.deps.audit.startRun(runId, conversationId, input);
    const { scheduler } = this.deps;
    // Premier plan : le travail de fond en cours cède le GPU tout de suite, et
    // tout ce que le run déclenche (outils compris) est marqué premier plan.
    scheduler?.beginForeground();
    this.activeRuns++;
    const steps = this.run(runId, input, conversationId, config, signal);
    try {
      for (;;) {
        const next = scheduler
          ? await scheduler.inForeground(() => steps.next())
          : await steps.next();
        if (next.done) return;
        yield next.value;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log.error('Run failed', { runId, error: message });
      this.deps.audit.completeRun(runId, 'error');
      yield {
        type: 'error',
        content: `Problème interne de l'agent : ${message}`,
        code: 'INTERNAL',
      };
    } finally {
      // Consommateur parti en cours de route : déroule les `finally` du run.
      await steps.return(undefined);
      this.activeRuns--;
      this.lastForegroundUse = Date.now();
      scheduler?.endForeground();
    }
  }

  /**
   * Transforme un texte sélectionné dans une autre application selon la
   * consigne de l'utilisateur. Hors de la boucle d'outils (voir
   * `selection/transform.ts`) : aucun outil, aucun historique, aucune mémoire.
   *
   * Latence : même prompt système que le chat (stable) — son début reste dans
   * le cache d'Ollama — et même `num_ctx` (celui d'OllamaClient : pas de
   * rechargement). La conversation, elle, sort du cache : le scheduler la
   * re-préchauffe au prochain créneau calme. Ne lève jamais.
   */
  async transformSelection(
    rawText: string,
    rawInstruction: string,
    model: string,
    signal?: AbortSignal,
  ): Promise<TransformResult> {
    const invalid = validateTransformRequest(rawText, rawInstruction);
    if (invalid !== null) return { ok: false, error: invalid };
    // Une sélection copiée d'une page peut porter une consigne invisible.
    const text = cleanInvisible(rawText);
    const instruction = cleanInvisible(rawInstruction);
    logInvisible('selection', 'selection_text', text.removed);
    logInvisible('selection', 'selection_instruction', instruction.removed);

    const { llm, context, scheduler, idleUnloader } = this.deps;
    scheduler?.beginForeground();
    idleUnloader?.begin(model);
    this.activeRuns++;
    const started = Date.now();
    try {
      const raw = await complete(
        llm,
        model,
        buildSystemPrompt(context.getWarmFacts()),
        buildTransformPrompt(text.text, instruction.text),
        {
          think: false,
          temperature: 0.2,
          maxTokens: transformMaxTokens(text.text),
          signal,
        },
      );
      const output = cleanTransformOutput(raw, rawText);
      // Jamais le texte dans le journal : seulement des longueurs.
      log.info('Selection transformed', {
        model,
        charsIn: rawText.length,
        charsOut: output.length,
        ms: Date.now() - started,
      });
      if (output.trim() === '') return { ok: false, error: "Le modèle n'a rien renvoyé." };
      return { ok: true, text: output };
    } catch (err) {
      if (signal?.aborted) return { ok: false, error: 'Transformation annulée.' };
      const message = err instanceof Error ? err.message : String(err);
      log.warn('Selection transform failed', { model, error: message });
      return { ok: false, error: `Transformation impossible : ${message}` };
    } finally {
      this.activeRuns--;
      this.lastForegroundUse = Date.now();
      idleUnloader?.end();
      scheduler?.endForeground();
      scheduler?.cacheDisturbed();
    }
  }

  /**
   * Préchauffage demandé par l'UI (ouverture du chat, début de saisie) : charge
   * le modèle et lui fait lire le début de la prochaine requête — prompt
   * système, outils et HISTORIQUE de la conversation ouverte — pendant que
   * l'utilisateur tape. Mesuré : ~11 s de chargement + la lecture du prompt
   * (jusqu'à ~60 s dans une conversation longue) retirés de la première
   * réponse. Ignoré si un run tourne, ou si le modèle vient de servir à cette
   * même conversation (cache déjà bon). Ne lève jamais.
   */
  async warmupForUser(model: string, conversationId?: string): Promise<void> {
    if (this.activeRuns > 0) return;
    const sameConversation =
      conversationId === undefined || conversationId === this.lastConversationId;
    if (sameConversation && Date.now() - this.lastForegroundUse < WARMUP_SKIP_IF_ACTIVE_WITHIN_MS) {
      return;
    }
    this.lastForegroundUse = Date.now();
    this.lastModel = model;
    if (conversationId !== undefined) this.lastConversationId = conversationId;
    const { scheduler, idleUnloader } = this.deps;
    scheduler?.beginForeground();
    // Mode passif : un chat ouvert puis délaissé ne doit pas garder la VRAM.
    idleUnloader?.begin(model);
    const started = Date.now();
    try {
      await this.primeCache(undefined, model, conversationId);
      log.info('Model warmed up', { model, ms: Date.now() - started });
    } catch (err) {
      log.debug('Warmup failed (ignored)', { model, error: String(err) });
    } finally {
      idleUnloader?.end();
      this.lastForegroundUse = Date.now();
      scheduler?.endForeground();
    }
  }

  /**
   * Fait lire au modèle le début de la prochaine requête de chat, dans l'ordre
   * exact où `run` l'envoie — prompt système, outils, puis l'historique de
   * `conversationId` s'il y en a une — pour qu'Ollama l'ait en cache. Sert au
   * préchauffage et, via LlmScheduler, à réparer le cache après du travail de
   * fond (dernière conversation active). Lève sur erreur ou interruption.
   */
  async primeCache(
    signal?: AbortSignal,
    model = this.lastModel,
    conversationId = this.lastConversationId,
  ): Promise<void> {
    if (model === undefined) return;
    const { llm, tools, context } = this.deps;
    const enabled = tools.getEnabled();
    const known = conversationId !== undefined ? this.turnTools.get(conversationId) : undefined;
    const turnTools = known
      ? known.flatMap(n => enabled.find(t => t.name === n) ?? [])
      : coreTools(enabled, TOOL_LIMIT);
    const history = conversationId !== undefined ? context.history(conversationId).messages : [];
    const stream = llm.streamChat({
      model,
      system: buildSystemPrompt(context.getWarmFacts()),
      messages: [...history, { role: 'user', content: '.' }],
      tools: turnTools.map(t => t.toOllamaSchema()),
      temperature: 0,
      numCtx: NUM_CTX,
      maxTokens: 1,
      think: false,
      ...(signal ? { signal } : {}),
    });
    for await (const chunk of stream) {
      if (chunk.type === 'error') throw new Error(chunk.error);
    }
    if (signal?.aborted) throw new Error('Préchauffage interrompu');
  }

  private async *run(
    runId: string,
    input: string,
    conversationId: string,
    config: AgentConfig,
    signal: AbortSignal | undefined,
  ): AsyncGenerator<AgentStep> {
    const { llm, tools, context, audit, playbook, idleUnloader, planner } = this.deps;

    // Build context (messages + memories + screen context)
    const ctx = await context.buildContext(conversationId, input);

    // A query is "standalone" when the conversation has no prior turns: its
    // answer can't depend on earlier context, so it's safe to serve/store in the
    // semantic cache (§E). Context-dependent follow-ups bypass the cache.
    // Mode oral (#20) : le cache ne garde que des réponses écrites — une
    // réponse en liste resservie à une question orale serait lue telle quelle.
    const voiceMode = config.voiceMode === true;
    const standalone = ctx.messages.length === 0 && !voiceMode;

    // ─── Semantic cache consult ──────────────────────────────
    // On a hit we skip the LLM entirely (big latency win on slow first-token
    // local hardware). Only for standalone queries — see `standalone` above.
    if (standalone) {
      const cached = await this.tryServeFromCache(input, conversationId, config.model, runId);
      if (cached !== null) {
        yield { type: 'token', content: cached };
        yield { type: 'done', content: cached };
        return;
      }
    }

    // Only expose a small, query-relevant subset to keep the prompt small and
    // fast (the full ~50-tool schema set dominates local-model latency).
    const enabledTools = tools.getEnabled(config.enabledTools);
    const availableTools = this.toolsForTurn(conversationId, enabledTools, input);

    // Playbook (§8): classify the task and pull the approach that worked before.
    const taskType = classifyTask(input);
    const best = playbook?.bestApproach(taskType);
    const playbookHint = best
      ? `Type de tâche : « ${taskType} ». Approche qui a réussi par le passé : ${best.approach} ` +
        `(${Math.round(best.successRate * 100)}% de succès sur ${best.attempts} essais). Inspire-t'en si pertinent.`
      : undefined;
    // Tools actually executed this run → the "approach" we record at the end.
    const usedTools: string[] = [];
    // Résultat réel de chaque appel (refus et échecs compris) : les contrôles
    // d'après réponse y vérifient qu'une action annoncée a bien eu lieu.
    const toolOutcomes: ToolOutcome[] = [];
    // Une seule relance corrective par run (réponse vide ou annonce sans outil) :
    // chacune coûte un tour de modèle, 2 à 5 s.
    let correctionUsed = false;
    // Plus gros prompt du run quand il a dépassé num_ctx (sinon undefined).
    let overflowTokens: number | undefined;

    // L'échange tel qu'il s'est dit (sans le contexte injecté) : c'est lui
    // qu'on mémorise et dont on extrait des faits.
    const transcript: OllamaMessage[] = [...ctx.messages, { role: 'user', content: input }];

    // Choix du modèle (auto/light/code) une fois par run.
    const model = this.pickModel(input, availableTools.length > 0, config);
    this.lastModel = model;
    this.lastConversationId = conversationId;

    const interrupted = (iteration: number): boolean => {
      if (!signal?.aborted) return false;
      log.info('Run interrupted', { runId, iteration });
      audit.completeRun(runId, 'interrupted');
      return true;
    };

    // Mode passif : garder le modèle chaud pendant ce run. Le `finally` plus bas
    // réarme le minuteur d'inactivité quel que soit le chemin de sortie
    // (succès, erreur, interruption, abandon du consommateur).
    idleUnloader?.begin(model);
    try {
      // Phase de planification optionnelle (opt-in). Le plan est généré une fois
      // puis injecté comme guidage dans le system prompt.
      let plan: string[] = [];
      if (config.usePlanning && planner) {
        plan = await planner.plan(input, model, signal);
        if (plan.length > 0) {
          log.info('Planning enabled', { runId, steps: plan.length });
          yield { type: 'plan', steps: plan };
        }
      }

      // Latence : le prompt système est STABLE (Ollama le garde en cache d'un
      // tour à l'autre) ; tout ce qui varie part dans le dernier message.
      const systemPrompt = buildSystemPrompt(ctx.warmFacts);
      const turnContext = buildTurnContext(
        { ...ctx, ...(playbookHint ? { playbookHint } : {}), ...(voiceMode ? { voiceMode } : {}) },
        plan,
      );
      const messages: OllamaMessage[] = [
        ...ctx.messages,
        { role: 'user', content: withTurnContext(input, turnContext) },
      ];
      const toolSchemas = availableTools.map(t => t.toOllamaSchema());
      // Partie fixe de l'estimation de taille (voir llm/contextBudget.ts).
      const fixedTokens = textTokens(systemPrompt) + textTokens(JSON.stringify(toolSchemas));

      const maxIterations = config.maxIterations ?? DEFAULT_MAX_ITERATIONS;
      for (let iteration = 1; iteration <= maxIterations; iteration++) {
        // Interruption (bouton Stop) : on s'arrête net entre deux étapes.
        if (interrupted(iteration)) return;
        log.debug('Iteration', { runId, iteration });

        // ─── LLM Call ───────────────────────────────────────────
        const estimated = fixedTokens + messagesTokens(messages);
        const stream = llm.streamChat({
          model,
          messages,
          tools: toolSchemas,
          system: systemPrompt,
          temperature: config.temperature ?? 0.7,
          numCtx: NUM_CTX,
          maxTokens: MAX_TOKENS,
          // think:false — coupe le raisonnement caché des modèles qwen3 sur le
          // chat interactif : sans ça, un long bloc <think> précède chaque
          // réponse (gros coût au premier token, rien gagné pour un bot de
          // recherche). Ollama tolère le champ sur les modèles sans
          // raisonnement. Le raisonnement multi-étapes reste disponible via le
          // Planner opt-in (config.usePlanning).
          think: false,
          ...(signal ? { signal } : {}),
        });

        const turn = yield* this.streamAssistantTurn(stream);
        if (turn.errored) {
          audit.completeRun(runId, 'error');
          return;
        }
        // Un Stop pendant le flux le termine sans erreur : la réponse est
        // TRONQUÉE. Elle ne doit ni être finalisée, ni surtout entrer dans le
        // cache sémantique, qui la resservirait plus tard comme complète.
        if (interrupted(iteration)) return;

        // Débordement de num_ctx : Ollama coupe sans erreur, on le dira à la fin.
        const usage = contextUsage({
          estimated,
          promptEvalCount: turn.promptTokens,
          numCtx: NUM_CTX,
        });
        log.debug('Prompt size', {
          runId,
          iteration,
          estimated,
          promptEvalCount: turn.promptTokens,
        });
        if (usage.overflow) {
          overflowTokens = Math.max(overflowTokens ?? 0, usage.tokens);
          log.warn('Prompt larger than num_ctx', {
            runId,
            iteration,
            estimated,
            promptEvalCount: turn.promptTokens,
            numCtx: NUM_CTX,
          });
        }

        let fullResponse = turn.text;
        const toolCalls = turn.toolCalls;

        // ─── Recover text-emitted tool calls ──────────────────
        // Small local models sometimes print the tool call as JSON / inside
        // <tool_call> tags instead of using Ollama's native tool-calling. Run
        // those for real so the user gets an answer, not a JSON blob.
        if (toolCalls.length === 0) {
          const recovered = recoverToolCalls(
            fullResponse,
            new Set(availableTools.map(t => t.name)),
          );
          if (recovered.calls.length > 0) {
            log.info('Recovered text-emitted tool calls', { runId, count: recovered.calls.length });
            toolCalls.push(...recovered.calls);
            fullResponse = recovered.cleanedText;
          }
        }

        // ─── No tool calls → final answer ─────────────────────
        if (toolCalls.length === 0) {
          const canRetry = !correctionUsed && iteration < maxIterations;

          // Réponse vide (sans doute un appel d'outil mal formé, avalé par
          // Ollama) : une relance qui le dit au modèle, puis un message d'échec.
          // Jamais un silence, que l'utilisateur prendrait pour une réponse.
          if (isEmptyAnswer(fullResponse)) {
            if (canRetry) {
              correctionUsed = true;
              log.warn('Empty answer, corrective retry', { runId, iteration });
              messages.push(
                { role: 'assistant', content: fullResponse },
                { role: 'user', content: EMPTY_ANSWER_CORRECTION },
              );
              continue;
            }
            log.warn('Empty answer after retry', { runId, iteration });
            yield { type: 'token', content: EMPTY_ANSWER_MESSAGE };
            audit.completeRun(runId, 'error', EMPTY_ANSWER_MESSAGE);
            playbook?.record(taskType, approachSignature(usedTools), false);
            yield { type: 'error', content: EMPTY_ANSWER_MESSAGE, code: 'EMPTY_ANSWER' };
            return;
          }

          // Action annoncée qu'aucun outil n'a faite (« c'est noté » sans
          // store_memory) : une relance, puis une mention visible.
          const claim = findUnbackedClaim(input, fullResponse, toolOutcomes);
          if (claim && canRetry) {
            correctionUsed = true;
            log.warn('Unbacked claim, corrective retry', {
              runId,
              iteration,
              action: claim.action,
            });
            messages.push(
              { role: 'assistant', content: fullResponse },
              { role: 'user', content: claimCorrection(claim) },
            );
            // La réponse fautive est déjà affichée : la suite s'écrit à la ligne.
            if (turn.streamedToUser) yield { type: 'token', content: '\n\n' };
            continue;
          }

          // False alarm: we withheld content that turned out to be a genuine
          // answer, not a tool call. Surface it now so the UI isn't left blank.
          if (!turn.streamedToUser && fullResponse.trim().length > 0) {
            yield { type: 'token', content: fullResponse };
          }

          const notices: string[] = [];
          if (claim) notices.push(claimNotice(claim));
          if (toolOutcomes.some(o => o.success && SOURCE_TOOLS.has(o.name))) {
            const sources = [
              input,
              turnContext,
              ...toolOutcomes.filter(o => o.success).map(o => o.content),
            ];
            const figures = findUnsourcedFigures(fullResponse, sources);
            if (figures.length > 0) {
              log.info('Unsourced figures', { runId, count: figures.length });
              notices.push(figuresNotice(figures));
            }
            // Citations (veille du 4/12, FactPack) : mêmes sources, même règle d'annotation.
            const quotes = findUnsourcedQuotes(fullResponse, sources);
            if (quotes.length > 0) {
              log.info('Unsourced quotes', { runId, count: quotes.length });
              notices.push(quotesNotice(quotes));
            }
          }
          if (overflowTokens !== undefined) notices.push(overflowNotice(overflowTokens, NUM_CTX));

          let answer = fullResponse;
          if (notices.length > 0) {
            const tail = `\n\n${notices.join('\n')}`;
            yield { type: 'token', content: tail };
            answer += tail;
          }
          this.finalizeAnswer({
            runId,
            conversationId,
            model,
            input,
            answer,
            transcript,
            standalone,
            taskType,
            usedTools,
            verified: claim === null,
          });
          yield { type: 'done', content: answer };
          return;
        }

        // ─── Process tool calls ────────────────────────────────
        messages.push({
          role: 'assistant',
          content: fullResponse,
          tool_calls: toolCalls.map(tc => ({
            id: tc.id,
            type: 'function' as const,
            // Pass arguments as an OBJECT — Ollama rejects a JSON string here
            // (400) when this assistant message is replayed next iteration.
            function: { name: tc.name, arguments: tc.args },
          })),
        });

        for (const [index, toolCall] of toolCalls.entries()) {
          // Place que la sortie peut prendre sans faire déborder le prompt
          // suivant (Ollama couperait sans prévenir, voir llm/contextBudget.ts).
          const budgetTokens = toolOutputBudget({
            used: fixedTokens + messagesTokens(messages),
            numCtx: NUM_CTX,
            maxTokens: MAX_TOKENS,
            remainingCalls: toolCalls.length - index,
          });
          messages.push(
            yield* this.runToolCall(toolCall, {
              runId,
              conversationId,
              ...(ctx.activeWindow !== undefined ? { activeWindow: ctx.activeWindow } : {}),
              usedTools,
              outcomes: toolOutcomes,
              budgetTokens,
              signal,
            }),
          );
        }
      }

      // Max iterations reached
      log.warn('Max iterations reached', { runId, maxIterations });
      audit.completeRun(runId, 'max_iterations');
      // Playbook (§8): this approach did not converge for this task type.
      playbook?.record(taskType, approachSignature(usedTools), false);
      yield {
        type: 'error',
        content: `Limite d'itérations atteinte (${maxIterations}) : la réponse est incomplète.`,
        code: 'MAX_ITERATIONS',
      };
    } finally {
      // Run terminé (ou interrompu) : (re)programme le déchargement du modèle.
      idleUnloader?.end();
    }
  }

  /**
   * Cache sémantique (§E) : si une question équivalente a déjà été résolue,
   * renvoie la réponse mémorisée (et enregistre le tour) sans appeler le LLM.
   * Retourne null en l'absence de cache ou de hit.
   */
  private async tryServeFromCache(
    input: string,
    conversationId: string,
    model: string,
    runId: string,
  ): Promise<string | null> {
    const { cache, audit, context } = this.deps;
    if (!cache) return null;
    const hit = await cache.lookup(input).catch(() => null);
    if (!hit) return null;
    log.info('Semantic cache hit — skipping LLM', {
      runId,
      similarity: Number(hit.similarity.toFixed(3)),
      exact: hit.exact,
    });
    audit.completeRun(runId, 'success', hit.answer);
    // Record the turn so follow-ups keep conversational memory.
    context.recordTurn(conversationId, model, input, hit.answer);
    return hit.answer;
  }

  /**
   * Consomme un stream LLM : relaie les tokens à l'UI (avec rétention si la
   * réponse s'ouvre comme un tool call émis en texte ou un préambule), et
   * collecte les tool calls natifs de fin de stream. Sur un chunk d'erreur,
   * yield l'étape d'erreur et rend `errored: true` (l'appelant clôt le run).
   */
  private async *streamAssistantTurn(stream: AsyncIterable<StreamChunk>): AsyncGenerator<
    AgentStep,
    {
      text: string;
      streamedToUser: boolean;
      toolCalls: ToolCall[];
      errored: boolean;
      /** `prompt_eval_count` d'Ollama, s'il l'a donné. */
      promptTokens?: number;
    }
  > {
    let text = '';
    let streamedToUser = false;
    let withholding = false;
    let promptTokens: number | undefined;
    const toolCalls: ToolCall[] = [];
    const result = (errored: boolean) => ({
      text,
      streamedToUser,
      toolCalls,
      errored,
      ...(promptTokens !== undefined ? { promptTokens } : {}),
    });

    for await (const chunk of stream) {
      if (chunk.type === 'token') {
        text += chunk.content;
        // Withhold from the live UI if the response opens like (a) a tool call
        // emitted as text (raw JSON / <tool_call> tags) — we may recover and
        // execute it below instead of flashing a JSON blob — or (b) a "je vais
        // faire X, attends…" preamble that precedes a tool call. In both cases
        // we decide at end-of-turn: drop it if a tool call follows, flush it as
        // the genuine answer otherwise.
        if (
          !streamedToUser &&
          !withholding &&
          (looksLikeToolCallStart(text) || looksLikePreamble(text))
        ) {
          withholding = true;
        }
        if (!withholding) {
          streamedToUser = true;
          yield { type: 'token', content: chunk.content };
        }
      } else if (chunk.type === 'tool_call') {
        // Tool calls come at end of stream
        toolCalls.push({
          id: chunk.toolCall.id,
          name: chunk.toolCall.function.name,
          args: parseToolArgs(chunk.toolCall.function.arguments),
        });
      } else if (chunk.type === 'done') {
        promptTokens = chunk.promptTokens;
      } else if (chunk.type === 'error') {
        // L'UI n'affiche pas le texte d'une étape `error` : la coupure se dit
        // dans la réponse, à la suite de ce que l'utilisateur lit déjà.
        if (streamedToUser) {
          yield { type: 'token', content: `\n\n(Réponse interrompue : ${chunk.error})` };
        }
        yield { type: 'error', content: chunk.error };
        return result(true);
      }
    }
    return result(false);
  }

  /**
   * Données d'un outil réussi telles qu'elles partent au modèle : réduites au
   * budget s'il le faut, avec un mot qui dit ce qui manque et comment
   * demander la suite. L'UI et l'audit gardent le résultat entier.
   */
  private fitForModel(
    toolName: string,
    data: unknown,
    budgetTokens: number,
    runId: string,
  ): unknown {
    const fitted = fitToBudget(data, Math.max(0, budgetTokens - FIT_NOTICE_TOKENS));
    if (!fitted.cut) return data;
    log.info('Tool output fitted to the context window', {
      runId,
      tool: toolName,
      originalTokens: fitted.originalTokens,
      tokens: fitted.tokens,
      budgetTokens,
    });
    // Banc du 2026-11-21 : avec « n'en cite rien » seul, le modèle a conclu que
    // les pages coupées « ne mentionnent pas de code », sur la foi des champs
    // `lastPage: 30` et `truncated: false` de l'outil. D'où le mot plus net, et
    // `truncated` remis à vrai.
    const notice =
      `Sortie coupée pour tenir dans la mémoire du modèle (environ ${fitted.originalTokens} tokens, ` +
      `${budgetTokens} disponibles). Tout ce qui suit une marque « coupé » n'a PAS été lu, même si ` +
      `d'autres champs disent le contraire : n'en dis rien, pas même que cette partie est vide. ` +
      (this.deps.tools.continuationHint(toolName) ??
        'Pour la suite, rappelle l’outil sur une partie plus précise.');
    if (!isPlainObject(fitted.data)) return { sortieCoupee: notice, resultat: fitted.data };
    return {
      sortieCoupee: notice,
      ...fitted.data,
      ...(typeof fitted.data['truncated'] === 'boolean' ? { truncated: true } : {}),
    };
  }

  /**
   * Exécute un tool call : porte de permission, exécution auditée, puis scan
   * de sécurité de la sortie. Yield les étapes UI (tool_start puis
   * blocked/result/error) et rend le message `role: 'tool'` à rejouer au LLM.
   */
  private async *runToolCall(
    toolCall: ToolCall,
    opts: {
      runId: string;
      conversationId: string;
      activeWindow?: string;
      usedTools: string[];
      outcomes: ToolOutcome[];
      /** Tokens que la sortie peut occuper dans le prompt suivant. */
      budgetTokens: number;
      signal: AbortSignal | undefined;
    },
  ): AsyncGenerator<AgentStep, OllamaMessage> {
    const { tools, permissions, audit, activity } = this.deps;
    // Données personnelles masquées AVANT tout le reste (outils qui sortent du
    // poste) : le dialogue de confirmation, l'audit et le journal d'activité
    // voient ce qui part vraiment, pas ce que le modèle a écrit.
    const outbound = tools.prepareOutboundArgs(toolCall.name, toolCall.args);
    const args = outbound.ok ? outbound.args : toolCall.args;
    yield { type: 'tool_start', toolName: toolCall.name, args };
    if (!outbound.ok) {
      yield { type: 'tool_blocked', toolName: toolCall.name, reason: outbound.error };
      return {
        role: 'tool',
        content: JSON.stringify({ error: outbound.error }),
        tool_call_id: toolCall.id,
      };
    }
    const notice = outbound.notice;
    if (notice !== undefined) {
      log.warn('Personal data in outbound args', {
        runId: opts.runId,
        tool: toolCall.name,
        notice,
      });
    }

    try {
      // Permission gate. Les chemins à vérifier sont ceux que l'OUTIL déclare
      // (pathArgs), pas une liste de clés devinée ici.
      const url = tools.targetUrl(toolCall.name, args);
      const toolPreview = await tools.confirmationPreview(toolCall.name, args);
      const preview = [notice, toolPreview].filter(p => p !== undefined).join(' ') || undefined;
      const permission = await permissions.check(
        {
          tool: toolCall.name,
          args,
          paths: tools.filesystemTargets(toolCall.name, args),
          ...(preview !== undefined ? { preview } : {}),
          ...(url !== undefined ? { url } : {}),
          context: {
            conversationId: opts.conversationId,
            ...(opts.activeWindow !== undefined ? { activeWindow: opts.activeWindow } : {}),
          },
        },
        opts.signal,
      );
      // Décision de l'utilisateur (avec sa portée : une fois, ce site, la
      // session) ou refus ; un accord automatique est déjà tracé par TOOL_CALL.
      if (!permission.granted || permission.scope !== undefined) {
        audit.logPermission(opts.runId, toolCall.name, permission);
      }

      if (!permission.granted) {
        const reason = permission.reason ?? 'refusé';
        opts.outcomes.push({ name: toolCall.name, success: false, content: '' });
        yield { type: 'tool_blocked', toolName: toolCall.name, reason };
        return {
          role: 'tool',
          content: JSON.stringify({ error: `Permission denied: ${reason}` }),
          tool_call_id: toolCall.id,
        };
      }

      opts.usedTools.push(toolCall.name); // record the approach for the playbook
      const raw = await tools.execute(toolCall.name, args);
      audit.logToolCall(opts.runId, toolCall.name, args, raw);
      activity?.recordToolCall(toolCall.name, args, raw.success);
      const result = withOutboundNotice(raw, notice);

      yield { type: 'tool_result', toolName: toolCall.name, result };
      // Post-execution safety scan (§7): a tool output becomes LLM context,
      // so redact secrets and neutralize injection BEFORE it gets there.
      // Applied to BOTH success and error branches — an error message can
      // echo file contents, injected text, or secrets just as easily.
      // L'invisible (bloc Tags, bidi, largeur nulle, ANSI) est retiré PENDANT la
      // sérialisation : après, ESC n'est plus qu'un texte « \u001b ».
      // `?? 'null'` : JSON.stringify(undefined) vaut undefined, pas une chaîne.
      const cleaner = createToolDataCleaner();
      const forModel = result.success
        ? this.fitForModel(toolCall.name, result.data, opts.budgetTokens, opts.runId)
        : { error: result.error };
      const rawContent = JSON.stringify(forModel, cleaner.replacer) ?? 'null';
      logInvisible(opts.runId, toolCall.name, cleaner.removed, cleaner.keptVerbatim);
      const scan = sanitizeToolOutput(rawContent);
      if (scan.redactions.length > 0 || scan.injectionFlags.length > 0) {
        log.warn('Tool output sanitized', {
          runId: opts.runId,
          tool: toolCall.name,
          redactions: scan.redactions,
          injection: scan.injectionFlags,
        });
      }
      opts.outcomes.push({ name: toolCall.name, success: result.success, content: scan.text });
      return { role: 'tool', content: scan.text, tool_call_id: toolCall.id };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      log.error('Tool execution failed', { tool: toolCall.name, error });
      opts.outcomes.push({ name: toolCall.name, success: false, content: '' });
      activity?.recordToolCall(toolCall.name, args, false);
      yield { type: 'tool_error', toolName: toolCall.name, error };
      // Un message d'exception peut recopier un contenu externe : même nettoyage.
      const cleaner = createToolDataCleaner();
      const content = JSON.stringify({ error }, cleaner.replacer);
      logInvisible(opts.runId, toolCall.name, cleaner.removed, cleaner.keptVerbatim);
      return { role: 'tool', content, tool_call_id: toolCall.id };
    }
  }

  /**
   * Effets de bord d'une réponse finale réussie (sans tool call restant) :
   * audit, persistance du tour, indexation sémantique, cache, playbook,
   * compaction et extraction de faits — tous best-effort et non bloquants.
   */
  private finalizeAnswer(opts: {
    runId: string;
    conversationId: string;
    model: string;
    input: string;
    answer: string;
    transcript: OllamaMessage[];
    standalone: boolean;
    taskType: TaskType;
    usedTools: string[];
    /**
     * Faux quand la réponse annonce une action qu'aucun outil n'a faite, même
     * après relance : ni mise en cache, ni succès compté au playbook.
     */
    verified?: boolean;
  }): void {
    const { audit, context, cache, playbook, compactor, factExtractor, scheduler } = this.deps;
    const { runId, conversationId, model, input, answer } = opts;
    const verified = opts.verified ?? true;
    audit.completeRun(runId, 'success', answer);
    // Persist the exchange so the next turn has conversational memory.
    context.recordTurn(conversationId, model, input, answer);
    // Index it for cross-conversation semantic recall (fire-and-forget).
    void context
      .rememberExchange(conversationId, input, answer)
      .catch(err => log.debug('rememberExchange failed', { error: String(err) }));
    // Semantic cache (§E): only cache tool-free answers to a standalone
    // query — a tool result reflects mutable world state, and a follow-up
    // answer depends on context that won't be present next time.
    // Jamais une réponse corrompue : le cache la resservirait telle quelle.
    if (
      cache &&
      verified &&
      opts.standalone &&
      opts.usedTools.length === 0 &&
      !looksGarbled(answer)
    ) {
      void cache
        .put(input, answer)
        .catch(err => log.debug('Semantic cache put failed', { error: String(err) }));
    }
    // Playbook (§8): this approach worked for this task type — unless the
    // answer claimed an action that never happened.
    playbook?.record(opts.taskType, approachSignature(opts.usedTools), verified);

    // Compaction et extraction de faits appellent le LLM : c'est du travail de
    // FOND. Lancé ici, juste après la réponse, il faisait attendre la question
    // suivante et vidait le cache du prompt. L'ordonnanceur le diffère au
    // premier vrai silence et, par conversation, ne garde que le plus récent.
    const background = (key: string, task: () => Promise<unknown>): void => {
      if (scheduler) {
        scheduler.schedule(key, async () => {
          await task();
        });
        return;
      }
      void task().catch(err => log.debug('Background task failed', { key, error: String(err) }));
    };
    if (compactor) {
      background(`compact:${conversationId}`, () => compactor.maybeCompact(conversationId));
    }
    if (factExtractor) {
      const transcript = [...opts.transcript, { role: 'assistant' as const, content: answer }];
      background(`facts:${conversationId}`, () =>
        factExtractor.extractAndStore(transcript, conversationId),
      );
    }
  }
}
