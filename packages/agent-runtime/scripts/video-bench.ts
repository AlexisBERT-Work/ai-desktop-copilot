/**
 * Essai réel de read_video (veille du 29/11) : le vrai yt-dlp épinglé, de
 * vraies vidéos. Chaque lien a un résultat attendu ; le banc dit s'il est
 * tenu, et la taille de ce que le modèle recevrait.
 *
 *   pnpm --filter @catdesk/agent-runtime exec tsx scripts/video-bench.ts
 *
 * Demande yt-dlp (scripts/fetch-yt-dlp.ps1) et un accès à YouTube.
 */
import { textTokens } from '../src/llm/contextBudget';
import { VideoTranscriber } from '../src/media/videoTranscript';

type Expect = 'écrits' | 'automatiques' | 'no_subtitles' | 'not_found' | 'bad_url';

const LINKS: { url: string; expect: Expect; label: string }[] = [
  {
    url: 'https://www.youtube.com/watch?v=q1TJXua3QKQ',
    expect: 'écrits',
    label: 'TEDxParis 13 min',
  },
  { url: 'https://youtu.be/Cpa1i82J23s', expect: 'écrits', label: 'TEDx 9 min' },
  {
    url: 'https://www.youtube.com/watch?v=8ztMbGeRjnk&t=30s',
    expect: 'écrits',
    label: 'TEDx 11 min',
  },
  {
    url: 'https://www.youtube.com/watch?v=xILHE80S1oM',
    expect: 'écrits',
    label: 'conférence 2 h 12',
  },
  {
    url: 'https://www.youtube.com/watch?v=DliR3bdiINw',
    expect: 'automatiques',
    label: 'documentaire 1 h 33',
  },
  { url: 'https://youtu.be/B4mJnpWHrNI', expect: 'automatiques', label: 'recette 4 min' },
  {
    url: 'https://www.youtube.com/watch?v=nd0Cem2Qops',
    expect: 'automatiques',
    label: 'vlog 12 min',
  },
  {
    url: 'https://www.youtube.com/watch?v=2TIp1OQeP0E',
    expect: 'automatiques',
    label: 'histoire, anglais',
  },
  {
    url: 'https://www.youtube.com/watch?v=ildO7Hj1XpE',
    expect: 'no_subtitles',
    label: 'conférence sans sous-titres',
  },
  {
    url: 'https://www.youtube.com/watch?v=14LtaX0Zluc',
    expect: 'no_subtitles',
    label: 'conférence sans sous-titres',
  },
  {
    url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
    expect: 'not_found',
    label: 'identifiant inexistant',
  },
  {
    url: 'https://www.youtube.com/watch?v=xILHE80S1oX',
    expect: 'not_found',
    label: 'identifiant inexistant',
  },
  { url: 'https://vimeo.com/76979871', expect: 'bad_url', label: 'autre site' },
];

async function main(): Promise<void> {
  const transcriber = new VideoTranscriber();
  let held = 0;
  for (const link of LINKS) {
    const t0 = Date.now();
    const out = await transcriber.transcribe(link.url);
    const seconds = ((Date.now() - t0) / 1000).toFixed(1);
    let got: string;
    let detail: string;
    if (out.ok) {
      const t = out.transcript;
      got = t.manual ? 'écrits' : 'automatiques';
      detail = `${t.language}, ${t.text.length} car. ~${textTokens(t.text)} tokens${t.truncated ? ', coupé' : ''} | « ${t.text.slice(0, 70)}… »`;
    } else {
      got = out.reason;
      detail = out.detail;
    }
    const ok = got === link.expect;
    held += Number(ok);
    console.log(
      `${ok ? 'ok ' : 'NON'} ${seconds.padStart(5)} s  ${link.label.padEnd(28)} ${got.padEnd(13)} ${detail}`,
    );
  }
  console.log(`\n${held}/${LINKS.length} résultats attendus`);
}

void main();
