import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import { DesktopHost } from '../../lib/desktopHost';

const argsSchema = z.object({
  window: z.string().min(1).max(200).describe("Titre (ou partie), nom d'appli ou id de la fenêtre"),
  element: z.string().min(1).max(120).describe("Nom affiché de l'élément, ex. « Enregistrer »"),
  note: z.string().max(120).optional().describe('Phrase courte : quoi faire ici'),
});
type Args = z.infer<typeof argsSchema>;

/**
 * Entoure un élément à l'écran pendant 8 s, avec une phrase. CatDesk montre,
 * l'utilisateur clique : ni souris ni clavier, d'où le risque `low`.
 *
 * L'élément est désigné par son **nom**, pas par le numéro que donne
 * `read_window` : à l'essai, un petit modèle inventait les numéros. Le cœur
 * Rust relit la fenêtre, et un nom absent, ambigu ou caché derrière une autre
 * fenêtre rend une erreur qui le dit, sans rien afficher.
 */
export class ShowOnScreenTool extends BaseTool<Args> {
  readonly name = 'show_on_screen';
  readonly description =
    "Montre où cliquer : entoure à l'écran un bouton, un menu ou un champ d'une fenêtre ouverte. Ne clique pas.";
  readonly category = 'screen' as const;
  readonly riskLevel = 'low' as const;
  readonly requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  readonly schema = jsonSchemaFrom(argsSchema);

  constructor(private readonly host: () => DesktopHost = () => DesktopHost.get()) {
    super();
  }

  async execute(args: Args): Promise<ToolResult> {
    const result = await this.host().request('show_on_screen', {
      window: args.window.trim(),
      element: args.element.trim(),
      // Une ligne : le cœur Rust refuse les retours à la ligne.
      note: (args.note ?? '').replace(/\s+/g, ' ').trim(),
    });
    return result.ok ? this.ok(result.data) : this.fail(result.error);
  }
}
