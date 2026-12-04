import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PinnedBinaryLocator,
  sha256File,
  statFile,
  type PinnedBinaryDeps,
} from '../lib/pinnedBinary';
import { runProcess, type RunProcessOptions } from '../lib/runProcess';

/**
 * Transcription d'une vidéo YouTube par ses sous-titres (veille du 29/11).
 *
 * Le travail est fait par yt-dlp (Unlicense), que l'utilisateur pose lui-même
 * (`scripts/fetch-yt-dlp.ps1`) et que l'agent ne lance que si son empreinte
 * est épinglée ici, comme Kensaku. Seule l'URL de la vidéo sort, reconstruite
 * à partir de son identifiant : jamais une URL ou une option fournie telle
 * quelle. De rsrc (MIT), on reprend la règle « connexion demandée ou CAPTCHA =
 * erreur, jamais résultat » : un échec rend une raison typée, pour que le
 * modèle ne résume pas une vidéo qu'il n'a pas lue.
 */

/**
 * Empreintes SHA-256 acceptées de `yt-dlp.exe`, relevées dans le
 * `SHA2-256SUMS` de la release et recoupées avec l'API GitHub. YouTube change
 * souvent : une nouvelle version s'ajoute ici, après lecture de ses notes.
 */
export const YTDLP_PINNED: Readonly<Record<string, string>> = {
  '622ed48023cac1daa52a3bf3a6ac38f03514de214b5f0fa069389fd0f6d17e5c': '2026.11.23',
};

/** Sous-titres et métadonnées seulement : une minute suffit, même lente. */
const TIMEOUT_MS = 90_000;
/** Une vidéo de deux heures fait ~100 000 caractères ; au-delà, coupé ici. */
export const MAX_TRANSCRIPT_CHARS = 120_000;

/** Où chercher yt-dlp : `CATDESK_YTDLP`, sinon `%LOCALAPPDATA%\nd-yt-dlp\yt-dlp.exe`. */
export function ytDlpCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const explicit = env['CATDESK_YTDLP']?.trim();
  if (explicit) return [explicit];
  const local = env['LOCALAPPDATA']?.trim();
  return local ? [join(local, 'nd-yt-dlp', 'yt-dlp.exe')] : [];
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

/** Identifiant d'une vidéo YouTube (watch, youtu.be, shorts, live, embed), ou null. */
export function parseYoutubeId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'watch') id = url.searchParams.get('v');
    else if (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed') {
      id = parts[1] ?? null;
    }
  }
  return id !== null && YOUTUBE_ID.test(id) ? id : null;
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * Sous-titres WebVTT → texte continu. Les sous-titres automatiques de YouTube
 * défilent : chaque repère reprend la ligne du précédent. Une ligne identique
 * à la dernière gardée est donc sautée, et les balises de minutage
 * (`<00:00:01.000>`, `<c>`) retirées.
 */
export function vttToText(vtt: string): string {
  const kept: string[] = [];
  let inNote = false;
  for (const raw of vtt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      inNote = false;
      continue;
    }
    if (inNote) continue;
    if (line.startsWith('NOTE')) {
      inNote = true;
      continue;
    }
    if (
      line === 'WEBVTT' ||
      line.startsWith('WEBVTT ') ||
      line.includes('-->') ||
      /^(Kind|Language|Style|Region):/.test(line) ||
      /^\d+$/.test(line)
    ) {
      continue;
    }
    const clean = line
      .replace(/<[^>]*>/g, '')
      .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ENTITIES[m] ?? m)
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || clean === kept[kept.length - 1]) continue;
    kept.push(clean);
  }
  return kept.join(' ');
}

export interface SubtitleChoice {
  /** Clé de la piste dans la fiche (`fr`, `en-US`, `fr-orig`…). */
  language: string;
  manual: boolean;
}

/**
 * La piste à télécharger, choisie dans la fiche de la vidéo : sous-titres
 * écrits par une personne (français, puis anglais, puis autre), sinon
 * automatiques dans la langue d'origine (`-orig`), sinon automatiques `fr` ou
 * `en` exactement. Une seule piste est demandée à YouTube : en réclamer
 * plusieurs (`fr.*`) tirait des dizaines de traductions automatiques, dont
 * une finissait en 429 et faisait tout échouer (essai réel du 2026-12-02).
 */
export function pickSubtitle(
  manualLangs: readonly string[],
  autoLangs: readonly string[],
): SubtitleChoice | null {
  const usable = (l: string) => l !== 'live_chat' && TRACK_KEY.test(l);
  const manual = manualLangs.filter(usable);
  const auto = autoLangs.filter(usable);
  const written =
    manual.find(l => l === 'fr' || l.startsWith('fr-')) ??
    manual.find(l => l === 'en' || l.startsWith('en-')) ??
    manual[0];
  if (written !== undefined) return { language: written, manual: true };
  const automatic =
    auto.find(l => l.endsWith('-orig')) ??
    auto.find(l => l === 'fr') ??
    auto.find(l => l === 'en') ??
    auto[0];
  return automatic === undefined ? null : { language: automatic, manual: false };
}

/** Clés d'un dictionnaire de pistes de la fiche (`subtitles`, `automatic_captions`). */
function trackKeys(value: unknown): string[] {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.keys(value)
    : [];
}

/**
 * Une clé de piste comme motif exact pour `--sub-langs`, qui lit une
 * expression régulière. Les clés de YouTube ne contiennent que lettres,
 * chiffres, `-` et `_` : une autre est écartée par `pickSubtitle`.
 */
function exactLang(language: string): string {
  return `^${language}$`;
}

const TRACK_KEY = /^[\w-]+$/;

export type VideoFailure =
  | 'absent'
  | 'untrusted'
  | 'bad_url'
  | 'no_subtitles'
  | 'blocked'
  | 'not_found'
  | 'failed';

export interface VideoTranscript {
  title: string;
  channel: string;
  /** AAAA-MM-JJ, ou null si YouTube ne la donne pas. */
  date: string | null;
  durationSeconds: number | null;
  language: string;
  manual: boolean;
  text: string;
  truncated: boolean;
  url: string;
  version: string;
}

export type VideoOutcome =
  | { ok: true; transcript: VideoTranscript }
  | { ok: false; reason: VideoFailure; detail: string };

function errorField(error: unknown, key: string): unknown {
  return typeof error === 'object' && error !== null
    ? (error as Record<string, unknown>)[key]
    : undefined;
}

/** Échec de yt-dlp → raison typée, d'après son message d'erreur. */
export function classifyYtDlpFailure(error: unknown): { reason: VideoFailure; detail: string } {
  if (errorField(error, 'killed') === true) {
    return { reason: 'failed', detail: `délai de ${TIMEOUT_MS / 1000} s dépassé` };
  }
  const stderr = String(errorField(error, 'stderr') ?? errorField(error, 'message') ?? '');
  const line =
    stderr
      .split(/\r?\n/)
      .find(l => l.includes('ERROR'))
      ?.replace(/^ERROR:\s*(\[[^\]]+\]\s*[\w-]+:\s*)?/, '')
      .trim()
      .slice(0, 200) ?? '';
  if (/private video|video is private/i.test(stderr)) {
    return { reason: 'not_found', detail: 'vidéo privée' };
  }
  if (/sign in to confirm|not a bot|captcha|http error 429|too many requests/i.test(stderr)) {
    return {
      reason: 'blocked',
      detail: line || 'YouTube demande une connexion ou une vérification',
    };
  }
  if (
    /video (?:is )?unavailable|has been removed|does not exist|http error 404|terminated/i.test(
      stderr,
    )
  ) {
    return { reason: 'not_found', detail: line || 'vidéo introuvable' };
  }
  const code = errorField(error, 'code');
  return { reason: 'failed', detail: line || `code ${String(code ?? '?')}` };
}

function isoDate(raw: unknown): string | null {
  return typeof raw === 'string' && /^\d{8}$/.test(raw)
    ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
    : null;
}

export interface VideoDeps extends PinnedBinaryDeps {
  run: (
    program: string,
    args: string[],
    opts: RunProcessOptions,
  ) => Promise<{ stdout: string; stderr: string }>;
  makeTempDir: () => Promise<string>;
  listDir: (dir: string) => Promise<string[]>;
  readText: (path: string) => Promise<string>;
  removeDir: (dir: string) => Promise<void>;
  /** Moteur JavaScript donné à yt-dlp (le Node de l'agent). */
  nodePath: string;
}

const DEFAULT_DEPS: VideoDeps = {
  candidates: () => ytDlpCandidates(),
  stat: statFile,
  sha256: sha256File,
  run: runProcess,
  makeTempDir: () => mkdtemp(join(tmpdir(), 'catdesk-video-')),
  listDir: dir => readdir(dir),
  readText: path => readFile(path, 'utf8'),
  removeDir: dir => rm(dir, { recursive: true, force: true }),
  nodePath: process.execPath,
};

export class VideoTranscriber {
  private readonly deps: VideoDeps;
  private readonly locator: PinnedBinaryLocator;

  constructor(deps: Partial<VideoDeps> = {}) {
    this.deps = { ...DEFAULT_DEPS, ...deps };
    this.locator = new PinnedBinaryLocator('yt-dlp', YTDLP_PINNED, this.deps);
  }

  async transcribe(rawUrl: string): Promise<VideoOutcome> {
    const id = parseYoutubeId(rawUrl);
    if (id === null) {
      return { ok: false, reason: 'bad_url', detail: "ce n'est pas un lien de vidéo YouTube" };
    }
    const located = await this.locator.locate();
    if ('skip' in located) return { ok: false, reason: located.skip, detail: located.detail };

    const url = `https://www.youtube.com/watch?v=${id}`;
    const dir = await this.deps.makeTempDir();
    const infoPath = join(dir, 'v.info.json');
    // Sans shell (execFile), configuration de l'utilisateur ignorée, une
    // seule vidéo, aucun média : la fiche d'abord, puis UNE piste choisie ici.
    const common = [
      '--ignore-config',
      '--no-playlist',
      '--skip-download',
      '--no-progress',
      '--js-runtimes',
      `node:${this.deps.nodePath}`,
      '-o',
      join(dir, 'v.%(ext)s'),
    ];
    const opts = { timeoutMs: TIMEOUT_MS, maxBuffer: 2_000_000 };
    try {
      try {
        await this.deps.run(located.path, [...common, '--write-info-json', '--', url], opts);
      } catch (error) {
        const { reason, detail } = classifyYtDlpFailure(error);
        return { ok: false, reason, detail };
      }

      let info: Record<string, unknown>;
      try {
        info = JSON.parse(await this.deps.readText(infoPath)) as Record<string, unknown>;
      } catch {
        return { ok: false, reason: 'failed', detail: 'fiche de la vidéo illisible' };
      }
      const choice = pickSubtitle(
        trackKeys(info['subtitles']),
        trackKeys(info['automatic_captions']),
      );
      if (choice === null) {
        return { ok: false, reason: 'no_subtitles', detail: 'aucun sous-titre, même automatique' };
      }

      // La fiche est rechargée (`--load-info-json`) : YouTube n'est plus
      // interrogé que pour la piste choisie.
      try {
        await this.deps.run(
          located.path,
          [
            ...common,
            '--load-info-json',
            infoPath,
            choice.manual ? '--write-subs' : '--write-auto-subs',
            '--sub-langs',
            exactLang(choice.language),
            '--sub-format',
            'vtt',
          ],
          opts,
        );
      } catch (error) {
        const { reason, detail } = classifyYtDlpFailure(error);
        return { ok: false, reason, detail };
      }

      const subtitleFile = `v.${choice.language}.vtt`;
      const files = await this.deps.listDir(dir).catch((): string[] => []);
      if (!files.includes(subtitleFile)) {
        return { ok: false, reason: 'failed', detail: `piste ${choice.language} non écrite` };
      }
      let text = vttToText(await this.deps.readText(join(dir, subtitleFile)));
      if (!text) {
        return { ok: false, reason: 'no_subtitles', detail: 'sous-titres vides' };
      }
      const truncated = text.length > MAX_TRANSCRIPT_CHARS;
      if (truncated) text = text.slice(0, MAX_TRANSCRIPT_CHARS);
      const str = (key: string) => (typeof info[key] === 'string' ? (info[key] as string) : '');
      const duration = info['duration'];
      return {
        ok: true,
        transcript: {
          title: str('title'),
          channel: str('channel') || str('uploader'),
          date: isoDate(info['upload_date']),
          durationSeconds: typeof duration === 'number' ? Math.round(duration) : null,
          language: choice.language,
          manual: choice.manual,
          text,
          truncated,
          url,
          version: located.version,
        },
      };
    } finally {
      await this.deps.removeDir(dir).catch(() => undefined);
    }
  }
}
