import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import type { VectorStore } from '../../memory/VectorStore';
import type { ForgetList } from '../../memory/ForgetList';

const argsSchema = z.object({
  content: z.string().min(1).describe('Information to store in memory'),
  tags: z.array(z.string()).optional().describe('Tags for retrieval'),
  restore: z
    .boolean()
    .optional()
    .describe("true seulement si l'utilisateur redemande de retenir ce qu'il avait fait oublier"),
});
type Args = z.infer<typeof argsSchema>;

const MAX_CHARS = 10_000;

export class StoreMemoryTool extends BaseTool<Args> {
  name = 'store_memory';
  description =
    'Stocke une information en mémoire sémantique persistante (préférences, faits, contexte projet) pour les sessions futures';
  category = 'memory' as const;
  riskLevel = 'medium' as const;
  requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  readonly schema = jsonSchemaFrom(argsSchema);

  constructor(
    private vectorStore: VectorStore,
    /** Ce que l'utilisateur a fait oublier (forget_memory). */
    private forgotten?: ForgetList,
  ) {
    super();
  }

  async execute(rawArgs: Args): Promise<ToolResult> {
    const args = rawArgs;
    if (typeof args.content !== 'string' || args.content.trim().length === 0) {
      return this.fail('content est requis');
    }
    if (args.content.length > MAX_CHARS) {
      return this.fail(`Contenu trop long: ${args.content.length} caractères (max: ${MAX_CHARS})`);
    }
    if (args.tags !== undefined && !Array.isArray(args.tags)) {
      return this.fail('tags doit être un tableau de chaînes');
    }

    try {
      // Un souvenir oublié n'est pas réappris en douce : seul l'utilisateur, en le
      // redemandant, lève la pierre tombale.
      const tomb = await this.forgotten?.blockingText(args.content);
      if (tomb && args.restore !== true) {
        return this.fail(
          `Non enregistré : l'utilisateur a demandé d'oublier « ${tomb.about} ». Ne le retiens que s'il le redemande lui-même, avec restore: true.`,
        );
      }
      if (tomb) this.forgotten?.remove(tomb.id);

      const tags = (args.tags ?? []).filter(t => typeof t === 'string' && t.length > 0);
      const id = await this.vectorStore.store(args.content.trim(), {
        source: 'store_memory',
        ...(tags.length > 0 ? { tags } : {}),
        storedAt: new Date().toISOString(),
      });

      if (id === null) return this.fail('Non enregistré : ce contenu touche un souvenir oublié.');
      return this.ok({
        id,
        stored: true,
        ...(tags.length > 0 ? { tags } : {}),
        ...(tomb ? { restored: `« ${tomb.about} » n'est plus oublié.` } : {}),
      });
    } catch (err) {
      return this.fail(`Erreur stockage mémoire: ${String(err)}`);
    }
  }
}
