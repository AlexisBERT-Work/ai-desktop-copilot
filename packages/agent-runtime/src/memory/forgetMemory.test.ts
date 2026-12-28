import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import type { OllamaMessage } from '@catdesk/shared-types';
import type { OllamaClient } from '../llm/OllamaClient';
import { ForgetList, keyTerms, touches } from './ForgetList';
import { describeMatches, findForgettable, forgetMemory, type ForgetTargets } from './forgetMemory';
import { VectorStore, type Embedder } from './VectorStore';
import { WarmMemoryStore } from './WarmMemoryStore';
import { SemanticCache } from './SemanticCache';
import { FactExtractor } from './FactExtractor';
import { ForgetMemoryTool } from '../tools/memory/ForgetMemoryTool';
import { StoreMemoryTool } from '../tools/memory/StoreMemoryTool';
import { expectFail, expectOk } from '../tools/base/testResult';

/** Modèle factice : l'extraction de faits « réapprend » toujours la même ville. */
function llmReplying(reply: string): OllamaClient {
  return {
    async *streamChat() {
      yield { type: 'token' as const, content: reply };
    },
  } as unknown as OllamaClient;
}

const LYON_FACT = '[{"kind":"fact","subject":"ville","value":"habite à Lyon","confidence":0.9}]';

describe('keyTerms / touches', () => {
  it('garde les mots porteurs, sans accents ni mots de la demande', () => {
    expect(keyTerms("Oublie que l'utilisateur habite à Lyon")).toEqual(['habit', 'lyon']);
    expect(keyTerms('le code du portail est 4521')).toEqual(['code', 'porta', '4521']);
  });

  it('reconnaît le souvenir dans un long échange, pas un texte voisin', () => {
    const tomb = { terms: keyTerms('habite à Lyon'), embedding: [] };
    expect(touches(tomb, 'Utilisateur: où je vis ?\nAssistant: Tu habites à Lyon.')).toBe(true);
    expect(touches(tomb, 'Lyon est la capitale de la gastronomie')).toBe(false);
    expect(touches(tomb, 'J’habite une maison')).toBe(false);
  });

  it('reconnaît une reformulation par la similarité d’embedding', () => {
    const tomb = { terms: ['zzzzz'], embedding: [1, 0, 0] };
    expect(touches(tomb, 'autre phrase', [0.99, 0.1, 0])).toBe(true);
    expect(touches(tomb, 'autre phrase', [0, 1, 0])).toBe(false);
    expect(touches(tomb, 'autre phrase', [1, 0])).toBe(false); // dimensions différentes
  });
});

describe('forget_memory, de bout en bout (veille du 3/12)', () => {
  let dir: string;
  let vectors: VectorStore;
  let warm: WarmMemoryStore;
  let cache: SemanticCache;
  let list: ForgetList;
  let targets: ForgetTargets;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'ndforget-test-'));
    vectors = new VectorStore(undefined, dir);
    await vectors.initialize();
    warm = new WarmMemoryStore(dir);
    await warm.initialize();
    cache = new SemanticCache(undefined, { dataDir: dir });
    cache.initialize();
    list = new ForgetList(undefined, dir);
    list.initialize();
    vectors.setForgetFilter(list);
    cache.setForgetFilter(list);
    targets = { list, vectors, warm, cache };

    await vectors.store("J'habite à Lyon, quartier de la Croix-Rousse", { source: 'store_memory' });
    await vectors.store('Utilisateur: rappelle-moi où je vis\nAssistant: Tu habites à Lyon.', {
      kind: 'exchange',
    });
    await vectors.store('Préfère VS Code pour coder', { source: 'store_memory' });
    warm.upsert({ kind: 'fact', subject: 'ville', value: 'habite à Lyon' });
    warm.upsert({ kind: 'preference', subject: 'editeur', value: 'préfère VS Code' });
    await cache.put('où est-ce que je vis ?', 'Tu habites à Lyon, d’après ta mémoire.');
  });

  afterEach(() => {
    warm.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("montre avant confirmation ce qu'il va effacer, sans rien toucher", async () => {
    const preview = describeMatches(await findForgettable(targets, 'habite à Lyon'));
    expect(preview).toContain('1 souvenir(s)');
    expect(preview).toContain('1 fait(s) durable(s)');
    expect(preview).toContain('1 échange(s) passé(s)');
    expect(preview).toContain('« habite à Lyon »');
    expect(warm.count()).toBe(2);
  });

  it('efface partout ce qui en parle et garde le reste', async () => {
    const report = await forgetMemory(targets, 'habite à Lyon');
    expect(report).toMatchObject({ memories: 1, exchanges: 1, facts: 1, cached: 1 });
    expect(warm.getActiveFacts().map(f => f.value)).toEqual(['préfère VS Code']);
    const left = await vectors.search('VS Code Lyon habite', { minScore: 0.01, limit: 10 });
    expect(left.map(r => r.content)).toEqual(['Préfère VS Code pour coder']);
    expect(await cache.lookup('où est-ce que je vis ?')).toBeNull();
  });

  it('oublier puis redemander : rien ne revient', async () => {
    await forgetMemory(targets, 'habite à Lyon');
    expect(await vectors.search('où est-ce que j’habite ?', { minScore: 0.01 })).toEqual([]);
    expect(warm.getActiveFacts().some(f => /lyon/i.test(f.value))).toBe(false);
  });

  it('oublier puis reparler du sujet : ni l’échange ni le fait ne sont réappris', async () => {
    await forgetMemory(targets, 'habite à Lyon');
    // Le tour suivant : l'utilisateur en reparle, l'échange est indexé, l'extracteur repasse.
    expect(
      await vectors.store('Utilisateur: il pleut à Lyon où j’habite', { kind: 'exchange' }),
    ).toBeNull();
    const extractor = new FactExtractor(llmReplying(LYON_FACT), 'm', warm, list);
    const msgs: OllamaMessage[] = [{ role: 'user', content: 'il pleut à Lyon où j’habite' }];
    expect(await extractor.extractAndStore(msgs)).toBe(0);
    expect(warm.getActiveFacts().some(f => /lyon/i.test(f.value))).toBe(false);
    await cache.put('quel temps chez moi ?', 'Il pleut à Lyon, où tu habites.');
    expect(cache.size()).toBe(0);
  });

  it('la pierre tombale survit au redémarrage', async () => {
    await forgetMemory(targets, 'habite à Lyon');
    const reloaded = new ForgetList(undefined, dir);
    reloaded.initialize();
    expect(reloaded.blocking('tu habites à Lyon')?.about).toBe('habite à Lyon');
  });

  it('store_memory refuse le souvenir oublié, sauf redemande explicite (restore)', async () => {
    await forgetMemory(targets, 'habite à Lyon');
    const tool = new StoreMemoryTool(vectors, list);
    const refused = await tool.run({ content: "L'utilisateur habite à Lyon" });
    expect(expectFail(refused).error).toContain('« habite à Lyon »');

    const restored = expectOk(
      await tool.run({ content: "L'utilisateur habite à Lyon", restore: true }),
    ).data;
    expect(restored).toMatchObject({ stored: true });
    expect(list.list()).toHaveLength(0);
  });

  it("l'outil rend un compte précis, et dit quand rien n'en parlait", async () => {
    const tool = new ForgetMemoryTool(targets);
    expect(await tool.confirmationPreview({ about: 'habite à Lyon' })).toContain('Sera effacé');
    const done = expectOk(await tool.run({ about: 'habite à Lyon' })).data;
    expect(done).toMatchObject({
      forgotten: 'habite à Lyon',
      erased: { memories: 1, facts: 1, past_exchanges: 1, cached_answers: 1 },
    });

    const nothing = expectOk(await tool.run({ about: 'mon numéro de badge 7781' })).data;
    expect(String((nothing as { note: string }).note)).toMatch(/^Rien en mémoire/);
    expect(list.list()).toHaveLength(2);
  });
});

describe('ForgetList et embeddings', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'ndforget-emb-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('bloque une reformulation sans mot commun quand les embeddings disent la même chose', async () => {
    const embedder: Embedder = {
      embed: async (text: string) => (/lyon|rhône/i.test(text) ? [1, 0] : [0, 1]),
    };
    const list = new ForgetList(embedder, dir);
    list.initialize();
    await list.add('habite à Lyon');
    expect(await list.blockingText('vit dans le Rhône')).not.toBeNull();
    expect(await list.blockingText('aime le café')).toBeNull();
  });

  it('une même demande ne pose qu’une pierre tombale', async () => {
    const list = new ForgetList(undefined, dir);
    list.initialize();
    await list.add('habite à Lyon');
    await list.add('Habite à Lyon ');
    expect(list.list()).toHaveLength(1);
  });
});
