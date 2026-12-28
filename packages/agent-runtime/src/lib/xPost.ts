/**
 * Un post X (Twitter) lu depuis son lien, sans compte ni clé : x.com ne renvoie
 * aucun texte à un simple GET (application JavaScript), alors on passe par l'API
 * JSON publique de FxEmbed (`api.fxtwitter.com`), qui sert les aperçus de liens
 * dans Discord ou Telegram. Idée de la veille du 11/12 (muse-xkit) ; aucun code repris.
 *
 * FxEmbed est un service tiers non officiel : il peut tomber ou être bloqué par X,
 * et l'identifiant du post lu part chez lui. Un échec est dit tel quel, jamais
 * comblé par un résumé.
 */
import { httpRequest, API_USER_AGENT } from './http';

const API = 'https://api.fxtwitter.com';

/**
 * Bornes de la sortie, réglées sur 20 vrais liens (2026-12-11) : avec 20 réponses
 * de 160 caractères et des textes alternatifs de 150, la sortie tient sous ~1 500
 * tokens (seuil de la veille). Un article long est coupé plus loin par `fitToBudget`.
 */
export const MAX_REPLIES = 20;
/** Avec un fil ou un article, le texte de l'auteur passe avant les réponses. */
export const MAX_REPLIES_WITH_LONG_TEXT = 10;
const REPLY_CHARS = 160;
const ALT_CHARS = 150;
const THREAD_POSTS = 10;
const THREAD_CHARS = 500;
const ARTICLE_CHARS = 8_000;

const X_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
]);

/**
 * L'identifiant du post si l'URL désigne un post X (`/<compte>/status/<id>`,
 * `/i/web/status/<id>`, avec ou sans `/photo/1` ni paramètres), sinon null. Pur.
 */
export function parseXStatusUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!X_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  const match = /^\/(?:[A-Za-z0-9_]{1,15}|i(?:\/web)?)\/status(?:es)?\/(\d{1,20})(?:\/|$)/.exec(
    parsed.pathname,
  );
  return match?.[1] ?? null;
}

export interface XPostView {
  url: string;
  source: string;
  author: string;
  date: string | null;
  text: string;
  article_title?: string;
  reposted_by?: string;
  replying_to?: string;
  quote?: { author: string; text: string };
  media?: string[];
  community_note?: string;
  stats: { replies: number; reposts: number; likes: number; views?: number };
  thread?: string[];
  replies?: { author: string; text: string; likes: number }[];
  replies_note: string;
}

export type XPostResult =
  | { ok: true; post: XPostView }
  | { ok: false; reason: 'not_found' | 'private' | 'unavailable'; message: string };

type Json = Record<string, unknown>;

function isRecord(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

function authorOf(post: Json): string {
  const a = isRecord(post['author']) ? post['author'] : {};
  const name = str(a['name']);
  const handle = str(a['screen_name']);
  if (name && handle) return `${name} (@${handle})`;
  return handle ? `@${handle}` : name || 'auteur inconnu';
}

function dateOf(post: Json): string | null {
  const ts = num(post['created_timestamp']);
  return ts > 0 ? new Date(ts * 1000).toISOString() : null;
}

function mediaOf(post: Json): string[] {
  const media = isRecord(post['media']) ? post['media'] : {};
  const all = Array.isArray(media['all']) ? media['all'] : [];
  const out: string[] = [];
  for (const item of all) {
    if (!isRecord(item)) continue;
    const type = str(item['type']);
    const alt = str(item['altText']) || str(item['alt_text']);
    let label = type === 'photo' ? 'photo' : type === 'gif' ? 'gif' : 'vidéo';
    const seconds = Math.round(num(item['duration']));
    if (label === 'vidéo' && seconds > 0) {
      label += ` (${Math.floor(seconds / 60)} min ${seconds % 60} s)`;
    }
    out.push(alt ? `${label} : « ${clip(alt, ALT_CHARS)} »` : label);
  }
  return out;
}

function noteOf(post: Json): string | undefined {
  const note = post['community_note'];
  if (typeof note === 'string' && note.trim()) return clip(note, 600);
  if (isRecord(note) && str(note['text'])) return clip(str(note['text']), 600);
  return undefined;
}

/**
 * Un article X (texte long) : `text` est vide, le contenu est en blocs façon
 * Draft.js (`article.content.blocks`). Titre et texte, puces gardées.
 */
function articleOf(post: Json): { title: string; text: string } | null {
  const article = isRecord(post['article']) ? post['article'] : null;
  if (!article) return null;
  const content = isRecord(article['content']) ? article['content'] : {};
  const blocks = Array.isArray(content['blocks']) ? content['blocks'].filter(isRecord) : [];
  const lines = blocks
    .map(b => {
      const text = str(b['text']).trim();
      if (!text) return '';
      return /list-item/.test(str(b['type'])) ? `- ${text}` : text;
    })
    .filter(Boolean);
  const text = lines.length > 0 ? lines.join('\n') : str(article['preview_text']);
  const cut = text.length > ARTICLE_CHARS ? `${text.slice(0, ARTICLE_CHARS - 1)}…` : text;
  return { title: str(article['title']), text: cut };
}

function handleOf(v: unknown): string {
  if (isRecord(v)) return str(v['screen_name']);
  return str(v);
}

/** Une réponse sans les « @compte » de tête, que X ajoute à chacune. */
function replyText(text: string): string {
  return text.replace(/^(?:@\w{1,15}\s+)+/, '');
}

/** Le JSON de FxEmbed (v2 `status`, v1 `tweet`) en vue courte pour le modèle. Pur. */
export function toPostView(
  url: string,
  post: Json,
  conversation?: { thread?: unknown; replies?: unknown },
): XPostView {
  const replyingTo = handleOf(post['replying_to']);
  const repostedBy = handleOf(post['reposted_by']);
  const article = articleOf(post);
  const quote = isRecord(post['quote']) ? post['quote'] : null;
  const media = mediaOf(post);
  const note = noteOf(post);
  const views = num(post['views']);
  const view: XPostView = {
    url,
    source: 'X, lu par FxEmbed (service tiers)',
    author: authorOf(post),
    date: dateOf(post),
    text: str(post['text']) || article?.text || '',
    ...(article?.title ? { article_title: article.title } : {}),
    ...(repostedBy ? { reposted_by: `@${repostedBy}` } : {}),
    ...(replyingTo ? { replying_to: `@${replyingTo}` } : {}),
    ...(quote ? { quote: { author: authorOf(quote), text: clip(str(quote['text']), 1_000) } } : {}),
    ...(media.length > 0 ? { media } : {}),
    ...(note ? { community_note: note } : {}),
    stats: {
      replies: num(post['replies']),
      reposts: num(post['reposts']) || num(post['retweets']),
      likes: num(post['likes']),
      ...(views > 0 ? { views } : {}),
    },
    replies_note: 'Réponses non lues : FxEmbed ne les a pas fournies.',
  };

  if (!conversation) return view;

  const id = str(post['id']);
  const thread = Array.isArray(conversation.thread) ? conversation.thread.filter(isRecord) : [];
  const others = thread.filter(p => str(p['id']) !== id);
  if (others.length > 0) {
    // Le fil d'une réponse contient les posts auxquels elle répond : l'auteur dit lequel.
    view.thread = others
      .slice(0, THREAD_POSTS)
      .map(p => `${authorOf(p)} : ${clip(str(p['text']), THREAD_CHARS)}`);
  }

  const replies = Array.isArray(conversation.replies)
    ? conversation.replies.filter(isRecord)
    : null;
  if (replies) {
    const longText = others.length > 0 || view.article_title !== undefined;
    const max = longText ? MAX_REPLIES_WITH_LONG_TEXT : MAX_REPLIES;
    view.replies = replies.slice(0, max).map(r => ({
      author: authorOf(r),
      text: clip(replyText(str(r['text'])), REPLY_CHARS),
      likes: num(r['likes']),
    }));
    const total = view.stats.replies;
    view.replies_note =
      view.replies.length === 0
        ? 'Aucune réponse visible.'
        : `${view.replies.length} réponses lues${total > view.replies.length ? ` sur ${total}` : ''}, dans l'ordre de X ; leur texte est coupé à ${REPLY_CHARS} caractères.`;
  }
  return view;
}

interface Fetched {
  status: number;
  body: Json | null;
}

async function getJson(path: string): Promise<Fetched> {
  const res = await httpRequest(`${API}${path}`, {
    timeoutMs: 10_000,
    maxBytes: 3_000_000,
    headers: { 'User-Agent': API_USER_AGENT, Accept: 'application/json' },
  });
  let body: unknown = null;
  try {
    body = JSON.parse(res.text) as unknown;
  } catch {
    body = null;
  }
  const code = isRecord(body) && typeof body['code'] === 'number' ? body['code'] : res.status;
  return { status: code, body: isRecord(body) ? body : null };
}

const NOT_FOUND =
  'Post introuvable : il a été supprimé, ou le lien est faux. Rien de ce post ne peut être résumé.';
const PRIVATE =
  'Post non lisible : le compte est protégé ou le contenu est restreint. Rien de ce post ne peut être résumé.';
const UNAVAILABLE =
  'FxEmbed, le service tiers qui lit X, ne répond pas. Réessaie plus tard, ou ouvre le lien avec browser_navigate puis browser_get_text.';

function failureFor(status: number): XPostResult | null {
  if (status === 404 || status === 400)
    return { ok: false, reason: 'not_found', message: NOT_FOUND };
  if (status === 401 || status === 403) return { ok: false, reason: 'private', message: PRIVATE };
  return null;
}

/**
 * Lit un post : la conversation v2 d'abord (post, fil et réponses en un appel),
 * puis le post seul en v2, puis en v1 si FxEmbed change ou tombe en partie.
 */
export async function fetchXPost(url: string, id: string): Promise<XPostResult> {
  const attempts: { path: string; pick: (b: Json) => Json | null; withReplies: boolean }[] = [
    {
      path: `/2/conversation/${id}`,
      pick: b => (isRecord(b['status']) ? b['status'] : null),
      withReplies: true,
    },
    {
      path: `/2/status/${id}`,
      pick: b => (isRecord(b['status']) ? b['status'] : null),
      withReplies: false,
    },
    {
      path: `/status/${id}`,
      pick: b => (isRecord(b['tweet']) ? b['tweet'] : null),
      withReplies: false,
    },
  ];

  for (const attempt of attempts) {
    let fetched: Fetched;
    try {
      fetched = await getJson(attempt.path);
    } catch {
      continue; // réseau ou délai : la voie suivante
    }
    const known = failureFor(fetched.status);
    if (known) return known;
    const post = fetched.body ? attempt.pick(fetched.body) : null;
    if (fetched.status === 200 && post) {
      const conversation =
        attempt.withReplies && fetched.body
          ? { thread: fetched.body['thread'], replies: fetched.body['replies'] }
          : undefined;
      return { ok: true, post: toPostView(url, post, conversation) };
    }
  }
  return { ok: false, reason: 'unavailable', message: UNAVAILABLE };
}
