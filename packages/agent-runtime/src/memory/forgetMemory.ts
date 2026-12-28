/**
 * Oublier un souvenir partout où il vit : mémoire sémantique (souvenirs posés
 * et échanges indexés), faits durables (mémoire warm, donc le prompt système)
 * et cache de réponses. La pierre tombale (ForgetList) empêche ensuite de le
 * réapprendre. Sans modèle : même critère pour l'aperçu, l'effacement et le
 * blocage, donc ce qui est montré avant confirmation est ce qui est effacé.
 */
import { touches, type ForgetList, type Tombstone } from './ForgetList';
import type { VectorStore } from './VectorStore';
import type { WarmMemoryStore } from './WarmMemoryStore';
import type { SemanticCache } from './SemanticCache';

export interface ForgetTargets {
  list: ForgetList;
  vectors: VectorStore;
  warm?: WarmMemoryStore | undefined;
  cache?: SemanticCache | undefined;
}

export interface ForgetMatches {
  /** Souvenirs posés par store_memory. */
  memories: { id: string; content: string }[];
  /** Échanges indexés automatiquement qui en parlent. */
  exchanges: { id: string; content: string }[];
  facts: { id: string; value: string }[];
}

export interface ForgetReport {
  tombstone: Tombstone;
  memories: number;
  exchanges: number;
  facts: number;
  cached: number;
  /** Quelques textes effacés, coupés, pour que l'agent dise ce qui est parti. */
  examples: string[];
}

function clip(text: string, max = 120): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

/** Ce que `about` désigne dans les mémoires, sans rien toucher (aperçu). */
export async function findForgettable(
  targets: ForgetTargets,
  about: string,
): Promise<ForgetMatches> {
  const probe = await targets.list.probe(about);
  const hits = targets.vectors.matching((content, embedding) => touches(probe, content, embedding));
  const memories: ForgetMatches['memories'] = [];
  const exchanges: ForgetMatches['exchanges'] = [];
  for (const h of hits) {
    const entry = { id: h.id, content: h.content };
    if (h.metadata?.['kind'] === 'exchange') exchanges.push(entry);
    else memories.push(entry);
  }
  const facts = (targets.warm?.matching(text => touches(probe, text)) ?? []).map(f => ({
    id: f.id,
    value: f.value,
  }));
  return { memories, exchanges, facts };
}

/** Phrase de la carte de confirmation : ce qui sera effacé, en clair. */
export function describeMatches(m: ForgetMatches): string {
  const parts: string[] = [];
  if (m.memories.length > 0) parts.push(`${m.memories.length} souvenir(s)`);
  if (m.facts.length > 0) parts.push(`${m.facts.length} fait(s) durable(s)`);
  if (m.exchanges.length > 0) parts.push(`${m.exchanges.length} échange(s) passé(s)`);
  const shown = [...m.facts.map(f => f.value), ...m.memories.map(x => x.content)]
    .slice(0, 3)
    .map(t => `« ${clip(t, 80)} »`);
  const what =
    parts.length === 0
      ? 'Rien en mémoire n’en parle encore.'
      : `Sera effacé : ${parts.join(', ')}${shown.length > 0 ? `, dont ${shown.join(', ')}` : ''}.`;
  return `${what} Ensuite, ce sujet ne sera plus retenu.`;
}

/** Efface ce que `about` désigne, puis pose la pierre tombale. */
export async function forgetMemory(targets: ForgetTargets, about: string): Promise<ForgetReport> {
  const found = await findForgettable(targets, about);
  const ids = new Set([...found.memories, ...found.exchanges].map(x => x.id));
  targets.vectors.deleteMany(ids);
  const facts = targets.warm?.deleteMany(found.facts.map(f => f.id)) ?? 0;
  const tombstone = await targets.list.add(about);
  const cached = targets.cache?.removeWhere(text => touches(tombstone, text)) ?? 0;
  return {
    tombstone,
    memories: found.memories.length,
    exchanges: found.exchanges.length,
    facts,
    cached,
    examples: [...found.facts.map(f => f.value), ...found.memories.map(x => x.content)]
      .slice(0, 5)
      .map(t => clip(t)),
  };
}
