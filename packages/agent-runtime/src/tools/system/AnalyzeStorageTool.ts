import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import { OcrSidecarClient } from '../../lib/ocrSidecar';

/**
 * Vide, et c'est une règle de sécurité : les emplacements mesurés sortent de la
 * liste blanche des chemins, donc le modèle ne peut en désigner aucun
 * (docs/SECURITE.md). Un argument en trop est ignoré.
 */
const argsSchema = z.object({});
type Args = z.infer<typeof argsSchema>;

type SidecarCall = (method: string, params: Record<string, unknown>) => Promise<unknown>;

// Le sidecar s'arrête de lui-même à 15 s ; la marge couvre son démarrage.
const defaultCall: SidecarCall = (method, params) =>
  OcrSidecarClient.get().call(method, params, 45_000);

/**
 * Ce qui remplit le disque (veille du 12/12) : tailles de dossiers connus et
 * des dossiers du profil, classées par ce qu'on risque à les vider. Lecture
 * seule (risque `low`) : aucun fichier n'est ouvert, supprimé ni nommé.
 */
export class AnalyzeStorageTool extends BaseTool<Args> {
  readonly name = 'analyze_storage';
  readonly description =
    "Mesure la place libre et ce qui remplit le disque dur : dossiers, jeux, caches, corbeille (15 s). À appeler aussi pour nettoyer ou vider, et AVANT de dire si un dossier peut être supprimé. Ne supprime rien ; n'utilise jamais run_command pour supprimer.";
  readonly category = 'system' as const;
  readonly riskLevel = 'low' as const;
  readonly requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  readonly schema = jsonSchemaFrom(argsSchema);

  constructor(private readonly call: SidecarCall = defaultCall) {
    super();
  }

  async execute(_args: Args): Promise<ToolResult> {
    try {
      return this.ok(await this.call('system.analyze_storage', {}));
    } catch (err) {
      return this.fail(`Mesure du disque impossible : ${String(err)}`);
    }
  }
}
