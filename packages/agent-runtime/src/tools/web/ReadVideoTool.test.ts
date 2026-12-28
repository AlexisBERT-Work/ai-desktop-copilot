import { describe, expect, it } from 'vitest';
import type { VideoOutcome } from '../../media/videoTranscript';
import { expectFail, expectOk } from '../base/testResult';
import { ReadVideoTool } from './ReadVideoTool';

const OK: VideoOutcome = {
  ok: true,
  transcript: {
    title: 'Comprendre les transformers',
    channel: 'Science Étonnante',
    date: '2026-11-15',
    durationSeconds: 3754,
    language: 'fr',
    manual: false,
    text: 'Bonjour à tous.',
    truncated: false,
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    version: '2026.11.23',
  },
};

const run = (outcome: VideoOutcome) =>
  new ReadVideoTool(async () => outcome).execute({ url: 'https://youtu.be/dQw4w9WgXcQ' });

describe('read_video', () => {
  it('rend titre, chaîne, date, durée, langue et texte', async () => {
    const { data } = expectOk(await run(OK));
    expect(data).toEqual({
      titre: 'Comprendre les transformers',
      chaine: 'Science Étonnante',
      date: '2026-11-15',
      duree: '1:02:34',
      langue: 'fr',
      sousTitres: 'automatiques',
      lien: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      texte: 'Bonjour à tous.',
    });
  });

  it('dit quand la fin manque', async () => {
    const { data } = expectOk(
      await run({
        ok: true,
        transcript: { ...OK.transcript, truncated: true, durationSeconds: 65 },
      }),
    );
    expect(data).toMatchObject({ duree: '1:05', note: expect.stringContaining('la fin') });
  });

  it('un échec dit que la vidéo n’a pas été lue, avec la raison', async () => {
    const { error } = expectFail(
      await run({ ok: false, reason: 'no_subtitles', detail: 'aucun sous-titre' }),
    );
    expect(error).toContain("son contenu n'a pas été lu");
    expect(error).toContain('no_subtitles');
  });

  it('yt-dlp absent : dit comment l’installer', async () => {
    const { error } = expectFail(
      await run({ ok: false, reason: 'absent', detail: 'yt-dlp introuvable' }),
    );
    expect(error).toContain('scripts/fetch-yt-dlp.ps1');
  });
});
