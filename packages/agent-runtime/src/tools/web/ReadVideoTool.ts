import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import {
  VideoTranscriber,
  type VideoFailure,
  type VideoOutcome,
} from '../../media/videoTranscript';

const argsSchema = z.object({
  url: z.string().trim().min(10).max(300).describe('Lien de la vidéo YouTube'),
});
type Args = z.infer<typeof argsSchema>;

/** Ce que le modèle lit d'un échec : la cause, et ce qu'il ne doit pas faire. */
const FAILURE_TEXT: Record<VideoFailure, string> = {
  absent:
    "yt-dlp n'est pas installé. L'utilisateur peut le poser avec « powershell -File scripts/fetch-yt-dlp.ps1 ».",
  untrusted:
    "yt-dlp a une empreinte inconnue, il n'a pas été lancé. Réinstaller la version épinglée (scripts/fetch-yt-dlp.ps1).",
  bad_url: "Ce lien n'est pas celui d'une vidéo YouTube.",
  no_subtitles:
    "Cette vidéo n'a pas de sous-titres, même automatiques : son contenu n'a pas été lu.",
  blocked:
    'YouTube a demandé une connexion ou une vérification : la vidéo n’a pas été lue. Une version plus récente de yt-dlp corrige souvent ce blocage.',
  not_found: 'Vidéo introuvable, privée ou supprimée.',
  failed: 'Lecture de la vidéo impossible.',
};

function duration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, '0');
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/**
 * « Résume cette vidéo » avec un lien YouTube (veille du 29/11) : titre,
 * chaîne, date et texte des sous-titres réels, voir `media/videoTranscript.ts`.
 * Risque `low` comme `read_webpage` : une lecture, et seule l'URL de la vidéo
 * sort. Un échec est un échec typé, jamais un résumé à vide. Le texte est
 * ensuite réduit à la place qui reste dans la fenêtre (`llm/fitToBudget.ts`).
 */
export class ReadVideoTool extends BaseTool<Args> {
  readonly name = 'read_video';
  readonly description =
    "Lit les sous-titres d'une vidéo YouTube (titre, chaîne, date, texte) pour la résumer ou y répondre.";
  readonly category = 'web' as const;
  readonly riskLevel = 'low' as const;
  readonly requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  override readonly continuationHint =
    'Si le texte est coupé, dire que la fin de la vidéo n’a pas été lue plutôt que de la deviner.';
  readonly schema = jsonSchemaFrom(argsSchema);

  constructor(
    private readonly transcribe: (url: string) => Promise<VideoOutcome> = url =>
      new VideoTranscriber().transcribe(url),
  ) {
    super();
  }

  async execute(args: Args): Promise<ToolResult> {
    const outcome = await this.transcribe(args.url);
    if (!outcome.ok) {
      return this.fail(`${FAILURE_TEXT[outcome.reason]} (${outcome.reason} : ${outcome.detail})`);
    }
    const t = outcome.transcript;
    return this.ok({
      titre: t.title,
      chaine: t.channel,
      ...(t.date === null ? {} : { date: t.date }),
      ...(t.durationSeconds === null ? {} : { duree: duration(t.durationSeconds) }),
      langue: t.language,
      sousTitres: t.manual ? 'écrits' : 'automatiques',
      lien: t.url,
      texte: t.text,
      ...(t.truncated ? { note: 'Transcription coupée : la fin de la vidéo manque.' } : {}),
    });
  }
}
