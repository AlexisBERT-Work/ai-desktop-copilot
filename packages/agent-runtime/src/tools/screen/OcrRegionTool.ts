import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import { OcrSidecarClient } from '../../lib/ocrSidecar';

const argsSchema = z.object({
  region: z
    .object({
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
    })
    .optional(),
  fullScreen: z.boolean().default(false),
  language: z.string().default('fra+eng').describe('Tesseract language codes'),
  layout: z
    .boolean()
    .default(false)
    .describe(
      'Texte rangé par zone (« en haut à droite ») : où est un bouton, une boîte de dialogue',
    ),
});
type Args = z.infer<typeof argsSchema>;

interface OcrResult {
  text: string;
  confidence: number;
}

/** Sortie de `layout: true` (veille du 25/11) : `ocr/tesseract_engine.py::zones_from_data`. */
export interface OcrZonesResult {
  zones: { position: string; text: string; confidence: number }[];
  text: string;
  confidence: number;
  warning?: string;
  truncated?: boolean;
}

/** Lit l'écran par zones nommées. Partagé avec le repli de `describe_screen`. */
export async function readScreenZones(params: {
  region?: Args['region'];
  activeWindowOnly?: boolean;
  language?: string;
}): Promise<OcrZonesResult> {
  return (await OcrSidecarClient.get().call(
    'ocr.capture_and_read',
    {
      ...(params.region ? { region: params.region } : {}),
      activeWindowOnly: params.activeWindowOnly ?? false,
      language: params.language ?? 'fra+eng',
      layout: true,
    },
    45_000,
  )) as OcrZonesResult;
}

/** Ce que le modèle voit des zones : le texte complet y est déjà, case par case. */
export function zonesForModel(result: OcrZonesResult): Record<string, unknown> {
  return {
    zones: result.zones,
    confidence: result.confidence,
    ...(result.warning === undefined ? {} : { warning: result.warning }),
    ...(result.truncated ? { truncated: true } : {}),
  };
}

export class OcrRegionTool extends BaseTool<Args> {
  readonly name = 'ocr_region';
  readonly description =
    "Lit le texte visible à l'écran via OCR Tesseract. Capture l'écran (ou une région) et en extrait tout le texte reconnu avec son niveau de confiance.";
  readonly category = 'screen' as const;
  readonly riskLevel = 'low' as const;
  readonly requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  readonly schema = jsonSchemaFrom(argsSchema);

  async execute(rawArgs: Args): Promise<ToolResult> {
    const args = rawArgs;
    const client = OcrSidecarClient.get();

    try {
      if (args.layout) {
        const zones = await readScreenZones({
          ...(args.region ? { region: args.region } : {}),
          language: args.language ?? 'fra+eng',
        });
        return this.ok(zonesForModel(zones));
      }

      const result = (await client.call(
        'ocr.capture_and_read',
        {
          ...(args.region ? { region: args.region } : {}),
          activeWindowOnly: false,
          language: args.language ?? 'fra+eng',
        },
        45_000, // OCR can take a few seconds on large screens
      )) as OcrResult;

      return this.ok({
        text: result.text,
        confidence: result.confidence,
        charCount: result.text.length,
        wordCount: result.text.split(/\s+/).filter(Boolean).length,
        // Plus de capture en base64 dans le résultat : le modèle de chat ne
        // voit pas les images, et jusqu'à 200 000 caractères de base64 y
        // étaient relus (~12 ms le token sur la machine cible).
      });
    } catch (err) {
      return this.fail(
        `OCR échoué: ${String(err)}. Vérifiez que Tesseract est installé et que le sidecar OCR tourne.`,
      );
    }
  }
}
