/**
 * « Oublie que… » qui tient (veille du 3/12, idée de QuoteMem ; aucun code repris).
 *
 * Effacer un souvenir ne suffit pas : l'extraction de faits (FactExtractor) et
 * l'indexation des échanges le réapprendraient au tour suivant. Une **pierre
 * tombale** garde donc ce que l'utilisateur a demandé d'oublier, et chaque
 * mémoire la consulte avant d'enregistrer ou de rendre quelque chose.
 *
 * Correspondance sans modèle (à l'inverse du juge LLM de QuoteMem) : tous les
 * mots porteurs du souvenir présents dans le texte (≥ 80 %, racines de 5
 * lettres), ou similarité d'embedding ≥ 0,85. Le premier attrape un long
 * échange qui en parle, le second une reformulation courte.
 */
import { cosineSimilarity, TolerantEmbedder, type Embedder } from './embedding';
import { createLogger } from '../logger';
import { dataPath } from '../lib/dataDir';
import { readJsonFile, writeJsonFile } from '../lib/persistence';

const log = createLogger('memory:forget');

/** Similarité d'embedding au-delà de laquelle un texte redit le souvenir oublié. */
export const FORGET_SIMILARITY = 0.85;
/** Part des mots porteurs du souvenir qui doivent figurer dans le texte. */
const LEXICAL_SHARE = 0.8;
const STEM = 5;

export interface Tombstone {
  id: string;
  /** Ce que l'utilisateur a demandé d'oublier, tel que l'agent l'a reformulé. */
  about: string;
  terms: string[];
  /** Vide si les embeddings étaient indisponibles : seul le critère lexical joue. */
  embedding: number[];
  createdAt: number;
}

/** Ce que les mémoires consultent avant d'enregistrer ou de rendre un texte. */
export interface ForgetFilter {
  /** La pierre tombale que `content` touche, ou null. `embedding` : celui du texte, s'il existe déjà. */
  blocking(content: string, embedding?: number[]): Tombstone | null;
}

// Mots-outils, pronoms, et mots de la demande elle-même (« oublie », « mémoire ») :
// ils ne disent rien du souvenir. Comparés sans accents.
const STOPWORDS = new Set(
  [
    'les des une est sont suis etait ete pour par sur dans avec sans que qui quoi quel quelle',
    'cet cette ces mon mes ton tes son ses notre nos votre vos leur leurs moi toi lui elle nous',
    'vous ils elles aux pas plus moins tout tous toute toutes comme mais donc car aussi tres',
    'bien avoir fait faire ont avais avait jamais rien ceci cela dont mien tien',
    'oublie oublier oublies efface effacer supprime supprimer retire retirer memoire souvenir',
    'souviens rappelle retiens retenir note information info sujet fait que',
    'utilisateur utilisatrice user',
  ]
    .join(' ')
    .split(' '),
);

/** Racines des mots porteurs d'un texte, sans doublon. Pur. */
export function keyTerms(text: string): string[] {
  const words = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  const out = new Set<string>();
  for (const w of words) {
    if (w.length < 3 && !/^\d{2,}$/.test(w)) continue;
    if (STOPWORDS.has(w)) continue;
    out.add(w.slice(0, STEM));
  }
  return [...out];
}

/** Le texte redit-il le souvenir oublié ? Pur. */
export function touches(
  tomb: Pick<Tombstone, 'terms' | 'embedding'>,
  content: string,
  embedding?: number[],
): boolean {
  if (tomb.terms.length > 0) {
    const present = new Set(keyTerms(content));
    const hits = tomb.terms.filter(t => present.has(t)).length;
    if (hits >= Math.ceil(tomb.terms.length * LEXICAL_SHARE)) return true;
  }
  return (
    embedding !== undefined &&
    embedding.length > 0 &&
    embedding.length === tomb.embedding.length &&
    cosineSimilarity(tomb.embedding, embedding) >= FORGET_SIMILARITY
  );
}

export class ForgetList implements ForgetFilter {
  private items: Tombstone[] = [];
  private readonly filePath: string;
  private readonly embedder: TolerantEmbedder;

  constructor(embedder?: Embedder, dataDir?: string) {
    this.filePath = dataPath('forgotten.json', dataDir);
    this.embedder = new TolerantEmbedder(embedder, log);
  }

  initialize(): void {
    const parsed = readJsonFile(this.filePath, log);
    if (Array.isArray(parsed)) this.items = parsed as Tombstone[];
    log.info('ForgetList initialized', { count: this.items.length });
  }

  list(): readonly Tombstone[] {
    return this.items;
  }

  /** Mots et embedding d'un souvenir, sans rien enregistrer (aperçu avant confirmation). */
  async probe(about: string): Promise<Pick<Tombstone, 'terms' | 'embedding'>> {
    return { terms: keyTerms(about), embedding: (await this.embedder.tryEmbed(about)) ?? [] };
  }

  /** Pose une pierre tombale ; la même demande deux fois n'en pose qu'une. */
  async add(about: string, now = Date.now()): Promise<Tombstone> {
    const text = about.trim();
    const same = this.items.find(t => t.about.toLowerCase() === text.toLowerCase());
    if (same) return same;
    const { terms, embedding } = await this.probe(text);
    const tomb: Tombstone = {
      id: crypto.randomUUID(),
      about: text,
      terms,
      embedding,
      createdAt: now,
    };
    this.items.push(tomb);
    this.persist();
    log.info('Tombstone added', {
      id: tomb.id,
      terms: terms.length,
      embedded: embedding.length > 0,
    });
    return tomb;
  }

  /** Retire une pierre tombale (l'utilisateur redemande explicitement de retenir). */
  remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter(t => t.id !== id);
    if (this.items.length === before) return false;
    this.persist();
    return true;
  }

  blocking(content: string, embedding?: number[]): Tombstone | null {
    if (this.items.length === 0) return null;
    return this.items.find(t => touches(t, content, embedding)) ?? null;
  }

  /** Comme `blocking`, en calculant l'embedding du texte si les mots ne suffisent pas. */
  async blockingText(content: string): Promise<Tombstone | null> {
    if (this.items.length === 0) return null;
    const lexical = this.blocking(content);
    if (lexical) return lexical;
    if (!this.items.some(t => t.embedding.length > 0)) return null;
    const embedding = await this.embedder.tryEmbed(content);
    return embedding ? this.blocking(content, embedding) : null;
  }

  private persist(): void {
    writeJsonFile(this.filePath, this.items, log);
  }
}
