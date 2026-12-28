/**
 * Citations de la réponse retrouvées dans les sources du tour.
 *
 * Un passage entre guillemets se lit comme les mots exacts d'une source : si
 * qwen3:14b le reformule ou l'invente, rien ne le signalait. Ici, tout passage
 * cité de 4 mots ou plus (« … », “ … ”, " … ") doit figurer dans ce que les
 * outils ont renvoyé, ou dans la demande. Sinon la réponse est ANNOTÉE, jamais
 * bloquée, comme pour les chiffres (numberCheck).
 *
 * Comparaison après normalisation : casse, accents gardés, apostrophes et
 * guillemets unifiés, ponctuation et espaces ramenés à un blanc. Une coupure
 * (« … », « [...] ») sépare la citation en morceaux vérifiés chacun.
 *
 * Idée reprise de FactPack (veille du 4/12) : aucun code repris.
 */

/** Mots en dessous desquels un passage entre guillemets est un terme, pas une citation. */
export const MIN_QUOTE_WORDS = 4;
/**
 * Part des trigrammes de racines retrouvés qui vaut citation fidèle : une
 * coquille ou un accord (« proche » pour « proches ») passe, une phrase
 * réécrite non. Mesuré sur 8 articles de presse (2026-12-11) : 368 recopies
 * de 92 vraies citations, aucune annotée à tort.
 */
const TRIGRAM_SHARE = 0.8;
/** Un mot changé fait perdre au plus 3 trigrammes : au-delà, la citation a été réécrite. */
const MAX_MISSING_TRIGRAMS = 3;
const STEM = 5;
/** Au-delà, ce n'est plus une citation mais un paragraphe mal fermé. */
const MAX_QUOTE_CHARS = 600;

// Un guillemet droit ouvre après un blanc ou une ponctuation, et ferme avant :
// `5"` (pouces) ou un guillemet isolé ne forment pas une paire.
const QUOTED =
  /«\s*([^«»]{1,600}?)\s*»|“([^“”]{1,600}?)”|(?<![\p{L}\p{N}])"([^"\n]{1,600}?)"(?![\p{L}\p{N}])/gu;

/** Code (bloc et en ligne) : les guillemets y sont de la syntaxe. */
function withoutCode(text: string): string {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
}

/**
 * Texte comparable : minuscules, apostrophes unifiées, ponctuation et blancs
 * réduits. Les sources arrivent en JSON (sortie d'outil) : `\n` y est deux
 * caractères, qui couperaient une citation à cheval sur deux lignes. Pur.
 */
export function normalizeForQuote(text: string): string {
  return text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[nrt"\\/]/g, ' ')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#39;|&apos;|&rsquo;|[’‘`´ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .replace(/'+/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function words(normalized: string): string[] {
  return normalized.split(' ').filter(Boolean);
}

/** Passages cités de la réponse, coupés aux ellipses, de `MIN_QUOTE_WORDS` mots ou plus. Pur. */
export function extractQuotes(answer: string): string[] {
  const out: string[] = [];
  for (const m of withoutCode(answer).matchAll(QUOTED)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (raw.length === 0 || raw.length > MAX_QUOTE_CHARS) continue;
    for (const piece of raw.split(/\[\s*(?:\.{3}|…)\s*\]|\(\s*(?:\.{3}|…)\s*\)|\.{3}|…/)) {
      const text = piece.trim();
      if (words(normalizeForQuote(text)).length >= MIN_QUOTE_WORDS && !out.includes(text)) {
        out.push(text);
      }
    }
  }
  return out;
}

function stems(normalized: string): string[] {
  return words(normalized).map(w => w.slice(0, STEM));
}

function trigrams(ws: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 3 <= ws.length; i++) out.push(ws.slice(i, i + 3).join(' '));
  return out;
}

/** La citation figure-t-elle dans le texte normalisé des sources ? Pur. */
export function quoteFound(quote: string, normalizedSources: string): boolean {
  const q = normalizeForQuote(quote);
  if (q.length === 0) return true;
  if (` ${normalizedSources} `.includes(` ${q} `)) return true;
  const grams = trigrams(stems(q));
  if (grams.length === 0) return false;
  const sourceGrams = new Set(trigrams(stems(normalizedSources)));
  const hits = grams.filter(g => sourceGrams.has(g)).length;
  return hits / grams.length >= TRIGRAM_SHARE && grams.length - hits <= MAX_MISSING_TRIGRAMS;
}

/** Citations de la réponse introuvables dans les sources, telles qu'écrites. Pur. */
export function findUnsourcedQuotes(answer: string, sources: readonly string[]): string[] {
  const quotes = extractQuotes(answer);
  if (quotes.length === 0) return [];
  const haystack = normalizeForQuote(sources.join('\n'));
  return quotes.filter(q => !quoteFound(q, haystack));
}

function clip(text: string, max = 60): string {
  const t = text.replace(/\s+/g, ' ');
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

/** Mention ajoutée à la réponse : au plus deux citations, coupées, pour rester lisible et audible. */
export function quotesNotice(quotes: readonly string[]): string {
  const shown = quotes.slice(0, 2).map(q => `« ${clip(q)} »`);
  const more =
    quotes.length > 2 ? ` (et ${quotes.length - 2} autre${quotes.length > 3 ? 's' : ''})` : '';
  const list = shown.length > 1 ? `${shown[0] ?? ''} et ${shown[1] ?? ''}` : (shown[0] ?? '');
  const what = quotes.length > 1 ? 'les citations' : 'la citation';
  const verb = quotes.length > 1 ? 'ne figurent pas' : 'ne figure pas';
  return `(Vérification : ${what} ${list}${more} ${verb} mot pour mot dans les sources consultées, à vérifier.)`;
}
