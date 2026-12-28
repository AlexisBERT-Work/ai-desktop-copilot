import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  MAX_TRANSCRIPT_CHARS,
  VideoTranscriber,
  YTDLP_PINNED,
  classifyYtDlpFailure,
  parseYoutubeId,
  pickSubtitle,
  vttToText,
  ytDlpCandidates,
  type VideoDeps,
} from './videoTranscript';

const PINNED = Object.keys(YTDLP_PINNED)[0] ?? '';
const ID = 'dQw4w9WgXcQ';

describe('parseYoutubeId', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`, ID],
    [`https://youtube.com/watch?v=${ID}&t=42s&list=PL123`, ID],
    [`https://m.youtube.com/watch?v=${ID}`, ID],
    [`https://youtu.be/${ID}?si=abc`, ID],
    [`https://www.youtube.com/shorts/${ID}`, ID],
    [`https://www.youtube.com/live/${ID}`, ID],
    [`https://www.youtube-nocookie.com/embed/${ID}`, ID],
  ])('%s', (url, id) => expect(parseYoutubeId(url)).toBe(id));

  it.each([
    'https://vimeo.com/123456',
    `https://evil.example/watch?v=${ID}`,
    `https://www.youtube.com.evil.example/watch?v=${ID}`,
    'https://www.youtube.com/watch?v=--exec=calc',
    'https://www.youtube.com/playlist?list=PL123',
    `file:///C:/watch?v=${ID}`,
    'pas une url',
  ])('refuse %s', url => expect(parseYoutubeId(url)).toBeNull());
});

describe('vttToText', () => {
  it('retire en-tête, minutage, balises, et fusionne les lignes qui défilent', () => {
    const vtt = [
      'WEBVTT',
      'Kind: captions',
      'Language: fr',
      '',
      '00:00:00.000 --> 00:00:02.000 align:start position:0%',
      'bonjour<00:00:00.500><c> à</c><00:00:01.000><c> tous</c>',
      '',
      '00:00:02.000 --> 00:00:04.000',
      'bonjour à tous',
      'aujourd&#39;hui on parle d&amp;IA',
      '',
      '00:00:04.000 --> 00:00:06.000',
      "aujourd'hui on parle d&IA",
      'et de voix',
      '',
      'NOTE ceci est un commentaire',
      'sur deux lignes',
      '',
      '12',
      '00:00:06.000 --> 00:00:07.000',
      'fin',
    ].join('\n');
    expect(vttToText(vtt)).toBe("bonjour à tous aujourd'hui on parle d&IA et de voix fin");
  });

  it('VTT vide : texte vide', () => expect(vttToText('WEBVTT\n\n')).toBe(''));
});

describe('pickSubtitle', () => {
  it('préfère les sous-titres écrits, en anglais si pas de français', () => {
    expect(pickSubtitle(['de', 'en'], ['fr', 'en-orig'])).toEqual({ language: 'en', manual: true });
    expect(pickSubtitle(['ar', 'fr-VCpDhaG5uF0'], [])).toEqual({
      language: 'fr-VCpDhaG5uF0',
      manual: true,
    });
  });
  it('sinon les automatiques dans la langue d’origine, jamais une traduction fr-xx', () => {
    expect(pickSubtitle([], ['fr-ar', 'fr', 'en', 'en-orig'])).toEqual({
      language: 'en-orig',
      manual: false,
    });
    expect(pickSubtitle([], ['fr-ar', 'de', 'fr'])).toEqual({ language: 'fr', manual: false });
  });
  it('ignore le chat en direct et les clés étranges ; rien → null', () => {
    expect(pickSubtitle(['live_chat'], [])).toBeNull();
    expect(pickSubtitle(['fr.*'], ['$(x)'])).toBeNull();
  });
});

describe('classifyYtDlpFailure', () => {
  const err = (stderr: string, extra: Record<string, unknown> = {}) =>
    Object.assign(new Error('Command failed'), { stderr, code: 1, ...extra });
  it.each([
    ['ERROR: [youtube] x: Private video. Sign in if you’ve been granted access', 'not_found'],
    ['ERROR: [youtube] x: Sign in to confirm you’re not a bot', 'blocked'],
    ['ERROR: [youtube] x: Sign in to confirm your age', 'blocked'],
    ['ERROR: unable to download: HTTP Error 429: Too Many Requests', 'blocked'],
    ['ERROR: [youtube] x: Video unavailable', 'not_found'],
    ['ERROR: [youtube] AAAAAAAAAAA: This video is unavailable', 'not_found'],
    ['ERROR: something odd', 'failed'],
  ])('%s', (stderr, reason) => expect(classifyYtDlpFailure(err(stderr)).reason).toBe(reason));
  it('délai dépassé', () => {
    expect(classifyYtDlpFailure(err('', { killed: true }))).toMatchObject({ reason: 'failed' });
  });
});

describe('épinglage', () => {
  it('le script d’installation pose une version épinglée ici, en ASCII', () => {
    const script = readFileSync(
      fileURLToPath(new URL('../../../../scripts/fetch-yt-dlp.ps1', import.meta.url)),
      'utf8',
    );
    const version = /\$Version = '([^']+)'/.exec(script)?.[1];
    const digest = /\$Sha256 = '([0-9a-f]{64})'/.exec(script)?.[1] ?? '';
    expect(version).toBeDefined();
    expect(YTDLP_PINNED[digest]).toBe(version);
    expect(/^[\t\n\r -~]*$/.test(script)).toBe(true);
  });
  it('candidats : variable explicite, sinon LOCALAPPDATA', () => {
    expect(ytDlpCandidates({ CATDESK_YTDLP: 'D:\\y.exe' })).toEqual(['D:\\y.exe']);
    expect(ytDlpCandidates({ LOCALAPPDATA: 'C:\\L' })[0]).toMatch(/nd-yt-dlp[\\/]yt-dlp\.exe$/);
    expect(ytDlpCandidates({})).toEqual([]);
  });
});

const INFO = JSON.stringify({
  title: 'Comprendre les transformers',
  channel: 'Science Étonnante',
  upload_date: '20261115',
  duration: 754.4,
  subtitles: { fr: [{}] },
  automatic_captions: { 'fr-orig': [{}] },
});

const VTT = ['WEBVTT', '', '00:00.000 --> 00:01.000', 'Bonjour.'].join('\n');

const YTDLP_PATH = String.raw`C:\L\nd-yt-dlp\yt-dlp.exe`;
const NODE_PATH = String.raw`C:\node\node.exe`;

/**
 * yt-dlp simulé : le premier appel écrit la fiche, le second la piste demandée
 * par `--sub-langs` (si elle existe dans `tracks`).
 */
function deps(
  over: Partial<VideoDeps> & { info?: string | null; tracks?: Record<string, string> } = {},
) {
  const info = over.info === undefined ? INFO : over.info;
  const tracks = over.tracks ?? { fr: VTT };
  const written: Record<string, string> = {};
  const removed: string[] = [];
  const d = {
    candidates: () => [YTDLP_PATH],
    stat: vi.fn(async () => ({ mtimeMs: 1, size: 2 })),
    sha256: vi.fn(async () => PINNED),
    run: vi.fn(async (_program: string, args: string[]) => {
      const langs = args[args.indexOf('--sub-langs') + 1];
      if (args.includes('--write-info-json')) {
        if (info !== null) written['v.info.json'] = info;
      } else if (langs !== undefined) {
        const lang = langs.replace(/^\^|\$$/g, '');
        const vtt = tracks[lang];
        if (vtt !== undefined) written[`v.${lang}.vtt`] = vtt;
      }
      return { stdout: '', stderr: '' };
    }),
    makeTempDir: async () => 'TMP',
    listDir: vi.fn(async () => Object.keys(written)),
    readText: vi.fn(async (path: string) => {
      const text = written[path.replace(/^TMP[/\\]/, '')];
      if (text === undefined) throw new Error(`ENOENT ${path}`);
      return text;
    }),
    removeDir: vi.fn(async (dir: string) => {
      removed.push(dir);
    }),
    nodePath: NODE_PATH,
    ...over,
  };
  return { d, removed };
}

const runArgs = (d: { run: unknown }, call: number) =>
  ((d.run as ReturnType<typeof vi.fn>).mock.calls[call] as unknown as [string, string[]])[1];

describe('VideoTranscriber', () => {
  it('lit les sous-titres écrits français et nettoie le dossier', async () => {
    const { d, removed } = deps();
    const out = await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}?t=3`);
    expect(out).toEqual({
      ok: true,
      transcript: {
        title: 'Comprendre les transformers',
        channel: 'Science Étonnante',
        date: '2026-11-15',
        durationSeconds: 754,
        language: 'fr',
        manual: true,
        text: 'Bonjour.',
        truncated: false,
        url: `https://www.youtube.com/watch?v=${ID}`,
        version: '2026.11.23',
      },
    });
    expect(removed).toEqual(['TMP']);
  });

  it('ne passe à yt-dlp que l’URL reconstruite, après --, sans config ni média', async () => {
    const { d } = deps();
    await new VideoTranscriber(d).transcribe(`https://www.youtube.com/watch?v=${ID}&list=PL1`);
    const [program, args] = (d.run as ReturnType<typeof vi.fn>).mock.calls[0] as unknown as [
      string,
      string[],
    ];
    expect(program).toBe('C:\\L\\nd-yt-dlp\\yt-dlp.exe');
    expect(args.slice(-2)).toEqual(['--', `https://www.youtube.com/watch?v=${ID}`]);
    expect(args).toEqual(
      expect.arrayContaining(['--ignore-config', '--skip-download', '--no-playlist']),
    );
    expect(args).toContain('node:C:\\node\\node.exe');
  });

  it('lien invalide : rien n’est lancé', async () => {
    const { d } = deps();
    const out = await new VideoTranscriber(d).transcribe('https://vimeo.com/1');
    expect(out).toMatchObject({ ok: false, reason: 'bad_url' });
    expect(d.sha256).not.toHaveBeenCalled();
    expect(d.run).not.toHaveBeenCalled();
  });

  it('binaire absent ou inconnu : jamais lancé', async () => {
    const absent = deps({ stat: vi.fn(async () => null) }).d;
    expect(await new VideoTranscriber(absent).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'absent',
    });
    const unknown = deps({ sha256: vi.fn(async () => 'f'.repeat(64)) }).d;
    expect(await new VideoTranscriber(unknown).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'untrusted',
    });
    expect(absent.run).not.toHaveBeenCalled();
    expect(unknown.run).not.toHaveBeenCalled();
  });

  it('second appel : la fiche rechargée, une seule piste exacte, aucune URL', async () => {
    const { d } = deps({
      info: JSON.stringify({ automatic_captions: { 'fr-ar': [], 'en-orig': [] } }),
      tracks: { 'en-orig': VTT },
    });
    const out = await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`);
    expect(out).toMatchObject({ ok: true, transcript: { language: 'en-orig', manual: false } });
    const args = runArgs(d, 1);
    expect(args).toEqual(expect.arrayContaining(['--load-info-json', '--write-auto-subs']));
    expect(args[args.indexOf('--sub-langs') + 1]).toBe('^en-orig$');
    expect(args).not.toContain('--');
    expect(args.join(' ')).not.toContain('youtube.com');
  });

  it('pas de sous-titres : échec typé, sans second appel', async () => {
    const { d } = deps({
      info: JSON.stringify({ title: 'x', subtitles: {}, automatic_captions: {} }),
    });
    expect(await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'no_subtitles',
    });
    expect(d.run).toHaveBeenCalledTimes(1);
  });

  it('fiche illisible : échec typé', async () => {
    const { d } = deps({ info: null });
    expect(await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'failed',
    });
  });

  it('yt-dlp en erreur sur la fiche : raison tirée de son message, dossier nettoyé', async () => {
    const { d, removed } = deps({
      run: vi.fn(async () => {
        throw Object.assign(new Error('fail'), {
          stderr: 'ERROR: [youtube] x: Sign in to confirm you’re not a bot',
          code: 1,
        });
      }),
    });
    expect(await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'blocked',
    });
    expect(removed).toEqual(['TMP']);
  });

  it('piste choisie non écrite par yt-dlp : échec typé', async () => {
    const { d } = deps({ tracks: {} });
    expect(await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`)).toMatchObject({
      ok: false,
      reason: 'failed',
      detail: 'piste fr non écrite',
    });
  });

  it('transcription très longue : coupée et signalée', async () => {
    const long = `WEBVTT

00:00.000 --> 00:01.000
${'a'.repeat(MAX_TRANSCRIPT_CHARS + 50)}`;
    const { d } = deps({ tracks: { fr: long } });
    const out = await new VideoTranscriber(d).transcribe(`https://youtu.be/${ID}`);
    expect(out.ok && out.transcript.truncated).toBe(true);
    expect(out.ok && out.transcript.text.length).toBe(MAX_TRANSCRIPT_CHARS);
  });
});
