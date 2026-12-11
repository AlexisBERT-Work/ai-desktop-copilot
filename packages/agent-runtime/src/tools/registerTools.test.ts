import { describe, expect, it } from 'vitest';
import { DEFAULT_PERMISSION_CONFIG } from '@catdesk/shared-types';
import { ToolRegistry } from '../ToolRegistry';
import {
  registerCoreTools,
  registerAutomationTools,
  RESEARCH_EXCLUDED,
  type ToolProfile,
} from './registerTools';
import { OllamaClient } from '../llm/OllamaClient';
import { coreTools } from '../llm/selectTools';
import { TOOL_KEYWORDS } from '../llm/toolKeywords';
import { VectorStore } from '../memory/VectorStore';
import { ForgetList } from '../memory/ForgetList';
import { MarketService } from '../market/MarketService';
import { SkillStore } from '../skills/SkillStore';
import type { SubAgentRunner } from '../SubAgentRunner';
import type { CronScheduler } from '../CronScheduler';

/**
 * Garde-fou anti-dérive : les métadonnées d'un outil vivent à deux endroits
 * (la classe *Tool.ts et DEFAULT_PERMISSION_CONFIG). Ce test échoue dès
 * qu'elles se désynchronisent — outil sans permission, permission orpheline,
 * ou riskLevel/requiresConfirmation divergents.
 */
function buildRegistry(profile: ToolProfile): ToolRegistry {
  const tools = new ToolRegistry();
  const llm = new OllamaClient({ baseUrl: 'http://127.0.0.1:1' });
  registerCoreTools(
    tools,
    {
      llm,
      vectorStore: new VectorStore(llm),
      forgetList: new ForgetList(),
      market: new MarketService([]),
      skills: new SkillStore('test-sans-skills'),
      localDailies: { list: () => [] },
      sharedDailies: { fetch: async () => ({ items: [] }) },
      defaultModel: 'test-model',
      visionModel: 'test-vision',
    },
    profile,
  );
  // Les constructeurs des outils d'automatisation ne font que stocker la
  // référence : des doubles vides suffisent pour inspecter les métadonnées.
  registerAutomationTools(tools, {} as SubAgentRunner, {} as CronScheduler);
  return tools;
}

describe('cohérence outils ↔ permissions', () => {
  const registry = buildRegistry('full');
  const registered = registry.getEnabled();
  const permissionNames = Object.keys(DEFAULT_PERMISSION_CONFIG.tools);

  it('enregistre bien les 76 outils', () => {
    expect(registered.length).toBe(76);
  });

  it('chaque outil enregistré a une entrée de permission', () => {
    const missing = registered.map(t => t.name).filter(name => !permissionNames.includes(name));
    expect(missing).toEqual([]);
  });

  it("chaque entrée de permission correspond à un outil enregistré (pas d'orphelin)", () => {
    const registeredNames = new Set(registered.map(t => t.name));
    const orphans = permissionNames.filter(name => !registeredNames.has(name));
    expect(orphans).toEqual([]);
  });

  it('riskLevel et requiresConfirmation concordent entre outil et permission', () => {
    const mismatches: string[] = [];
    for (const tool of registered) {
      const perm = DEFAULT_PERMISSION_CONFIG.tools[tool.name];
      if (!perm) continue; // couvert par le test précédent
      if (perm.riskLevel !== tool.riskLevel) {
        mismatches.push(
          `${tool.name}: riskLevel outil=${tool.riskLevel} permission=${perm.riskLevel}`,
        );
      }
      if (perm.requiresConfirmation !== tool.requiresConfirmation) {
        mismatches.push(
          `${tool.name}: requiresConfirmation outil=${tool.requiresConfirmation} permission=${perm.requiresConfirmation}`,
        );
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("chaque outil expose un schéma d'arguments non vide", () => {
    const empty = registered
      .filter(t => !t.schema || Object.keys(t.schema).length === 0)
      .map(t => t.name);
    expect(empty).toEqual([]);
  });

  /**
   * Garde-fou de la liste blanche des chemins : un argument qui NOMME un
   * chemin doit être déclaré dans `pathArgs`, sinon le moteur de permissions
   * ne le voit pas (c'était le cas de `vault` et `paths`). Seules exceptions :
   * les pathspecs git, relatives au dépôt `workdir` — pas des cibles disque.
   */
  it('tout argument-chemin est déclaré dans pathArgs (sauf pathspec git)', () => {
    const PATH_LIKE = /^(path|paths|db_path|vault|file|file_path|dir|directory|output)$/;
    const GIT_PATHSPEC = new Set(['bisect_guided', 'resolve_conflicts', 'summarize_git_log']);
    const undeclared: string[] = [];
    for (const tool of registered) {
      const declared = new Set((tool as unknown as { pathArgs: readonly string[] }).pathArgs);
      for (const key of Object.keys(tool.schema.properties ?? {})) {
        if (!PATH_LIKE.test(key) || declared.has(key)) continue;
        if (key === 'path' && GIT_PATHSPEC.has(tool.name)) continue;
        undeclared.push(`${tool.name}.${key}`);
      }
    }
    expect(undeclared).toEqual([]);
  });
});

describe("profil 'research' (bot articles + recherche)", () => {
  const registry = buildRegistry('research');
  const names = new Set(registry.getEnabled().map(t => t.name));

  it('masque les outils dev/infra', () => {
    const leaked = [...RESEARCH_EXCLUDED].filter(n => names.has(n));
    expect(leaked).toEqual([]);
  });

  it('garde les outils recherche/presse essentiels', () => {
    for (const n of [
      'search_dailies',
      'read_webpage',
      'fetch_tech_news',
      'search_memory',
      'schedule_task',
      'run_subagent',
    ]) {
      expect(names.has(n), n).toBe(true);
    }
  });

  it('compte : catalogue complet moins les exclusions', () => {
    expect(names.size).toBe(76 - RESEARCH_EXCLUDED.size);
  });
});

/**
 * Hors noyau, un outil n'est proposé au modèle que si la phrase le désigne. Sans
 * mots-clés, il dépend de la description, écrite pour le modèle et non pour les
 * mots de l'utilisateur : c'est ainsi que read_calendar restait injoignable.
 */
describe('cohérence outils ↔ mots-clés de sélection', () => {
  it('chaque entrée de TOOL_KEYWORDS désigne un outil réel', () => {
    const names = new Set(
      buildRegistry('full')
        .getEnabled()
        .map(t => t.name),
    );
    expect(Object.keys(TOOL_KEYWORDS).filter(name => !names.has(name))).toEqual([]);
  });

  it('chaque outil hors noyau a des mots-clés, profil full compris', () => {
    const tools = buildRegistry('full').getEnabled();
    const core = new Set(coreTools(tools, 1).map(t => t.name));
    const bare = tools.map(t => t.name).filter(n => !core.has(n) && !TOOL_KEYWORDS[n]?.length);
    expect(bare).toEqual([]);
  });
});
