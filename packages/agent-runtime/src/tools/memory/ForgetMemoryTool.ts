import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import {
  describeMatches,
  findForgettable,
  forgetMemory,
  type ForgetTargets,
} from '../../memory/forgetMemory';

const argsSchema = z.object({
  about: z
    .string()
    .min(2)
    .max(300)
    .describe("Ce qu'il faut oublier, avec les mots de l'utilisateur (ex. « habite à Lyon »)"),
});
type Args = z.infer<typeof argsSchema>;

/**
 * « Oublie que… » (veille du 3/12, Plan H point H4) : efface ce qui en parle
 * dans toutes les mémoires et empêche de le réapprendre (memory/ForgetList).
 * Confirmation à chaque appel : la carte dit ce qui sera effacé.
 */
export class ForgetMemoryTool extends BaseTool<Args> {
  name = 'forget_memory';
  description =
    "Oublie un souvenir à la demande de l'utilisateur : l'efface de la mémoire et empêche de le réapprendre";
  category = 'memory' as const;
  riskLevel = 'medium' as const;
  requiresConfirmation = true;
  override readonly argsSchema = argsSchema;
  readonly schema = jsonSchemaFrom(argsSchema);

  constructor(private readonly targets: ForgetTargets) {
    super();
  }

  override async confirmationPreview(args: Record<string, unknown>): Promise<string | undefined> {
    const about = args['about'];
    if (typeof about !== 'string' || about.trim().length < 2) return undefined;
    return describeMatches(await findForgettable(this.targets, about.trim()));
  }

  async execute(args: Args): Promise<ToolResult> {
    try {
      const report = await forgetMemory(this.targets, args.about.trim());
      const erased = report.memories + report.exchanges + report.facts + report.cached;
      return this.ok({
        forgotten: report.tombstone.about,
        erased: {
          memories: report.memories,
          facts: report.facts,
          past_exchanges: report.exchanges,
          cached_answers: report.cached,
        },
        ...(report.examples.length > 0 ? { examples: report.examples } : {}),
        note:
          (erased === 0 ? 'Rien en mémoire n’en parlait. ' : '') +
          'Ce sujet ne sera plus retenu ni rappelé. La conversation en cours le contient encore.',
      });
    } catch (err) {
      return this.fail(`Oubli impossible : ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
