import { access } from 'fs/promises';
import { z } from 'zod';
import type { ToolResult } from '@catdesk/shared-types';
import { BaseTool } from '../base/BaseTool';
import { jsonSchemaFrom } from '../base/zodSchema';
import { runProcess } from '../../lib/runProcess';

const argsSchema = z.object({
  db_path: z.string().min(1).describe('Path to the SQLite database file'),
  query: z.string().min(1).describe('SQL to execute'),
  read_only: z
    .boolean()
    .default(true)
    .describe('Reject anything but SELECT/PRAGMA/EXPLAIN when true'),
});
type Args = z.infer<typeof argsSchema>;

/**
 * Vrai si la requête contient une « commande point » du CLI sqlite3
 * (`.shell`, `.system`, `.import`, `.output`…). Elles ne sont pas du SQL :
 * `.shell`/`.system` lancent une commande arbitraire, les autres lisent ou
 * écrivent des fichiers hors de la base. En lecture seule, la garde SQL les
 * refusait déjà ; avec `read_only=false` (outil SANS confirmation), plus rien
 * ne les arrêtait. Toujours refusées. Pur.
 */
export function hasDotCommand(sql: string): boolean {
  return sql.split(/\r?\n/).some(line => line.trimStart().startsWith('.'));
}

/**
 * Le code SQL seul, lu en une passe comme le fait SQLite : un littéral '…' est vidé
 * (un mot dans une chaîne n'est pas un appel), un identifiant "…", […] ou `…` garde
 * son nom sans ses délimiteurs, un commentaire devient un blanc. En une seule passe,
 * un `--` dans une chaîne ne peut pas « commenter » la suite et y cacher un appel.
 */
export function sqlCodeOnly(sql: string): string {
  return sql.replace(
    /'(?:[^']|'')*'?|"((?:[^"]|"")*)"?|\[([^\]]*)\]?|`((?:[^`]|``)*)`?|--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g,
    (token, dq?: string, br?: string, bt?: string) => {
      if (token.startsWith("'")) return "''";
      const name = dq ?? br ?? bt;
      return name !== undefined ? ` ${name} ` : ' ';
    },
  );
}

/**
 * Fonctions SQL qui touchent au disque hors de la base. Le shell `sqlite3` fournit
 * `readfile`, `writefile`, `edit`, `fsdir`, `zipfile`, et laisse `load_extension`
 * ouvert : `SELECT writefile('…', '…')` commence par SELECT, passait la garde de
 * lecture, et `-readonly` ne protège que la base, pas le disque. `-safe` en bloque
 * une partie (pas `fsdir` ni `zipfile`) ; cette liste est la seconde barrière.
 */
const SQLITE_FILE_FUNCTIONS = [
  'readfile',
  'writefile',
  'edit',
  'fsdir',
  'lsdir',
  'load_extension',
  'fts3_tokenizer',
  'zipfile',
  'zipfile_cds',
  'sqlar_compress',
  'sqlar_uncompress',
] as const;

const FILE_FUNCTION_CALL = new RegExp(`\\b(${SQLITE_FILE_FUNCTIONS.join('|')})\\s*\\(`, 'i');

/**
 * Ce qui, dans la requête, lit ou écrit un fichier hors de la base : un appel à une
 * fonction fichier, `ATTACH` (n'importe quelle base du disque, hors liste blanche)
 * ou `VACUUM INTO` (copie de la base vers n'importe quel chemin). Renvoie le motif
 * trouvé, ou null. Refusé dans les deux modes, lecture comme écriture. Pur.
 */
export function sqliteFileAccess(sql: string): string | null {
  const code = sqlCodeOnly(sql);
  const call = FILE_FUNCTION_CALL.exec(code);
  if (call?.[1]) return `${call[1].toLowerCase()}()`;
  if (/\battach\b/i.test(code)) return 'ATTACH';
  if (/\bvacuum\s+into\b/i.test(code)) return 'VACUUM INTO';
  return null;
}

/** Le `sqlite3` installé ne connaît pas `-safe` (avant la 3.37). */
function safeModeUnsupported(msg: string): boolean {
  return /unknown option:?\s*-{1,2}safe/i.test(msg);
}

/** Refus du mode sûr du shell (`-safe`) : une fonction ou commande interdite. */
function blockedBySafeMode(msg: string): boolean {
  return /not authorized|prohibited in --safe mode|cannot run .* in safe mode/i.test(msg);
}

// Only SELECT / PRAGMA(read) / EXPLAIN / WITH…SELECT are considered read-only.
export function isReadOnlyQuery(sql: string): boolean {
  // Strip comments and leading whitespace.
  const cleaned = sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  if (cleaned.length === 0) return false;

  // Reject multiple statements (defense against piggy-backed writes).
  const withoutTrailing = cleaned.replace(/;\s*$/, '');
  if (withoutTrailing.includes(';')) return false;

  const first = withoutTrailing.match(/^\s*(\w+)/)?.[1]?.toLowerCase() ?? '';
  if (first === 'select' || first === 'explain' || first === 'with') return true;
  if (first === 'pragma') {
    // A pragma that assigns a value (pragma x = y) can mutate; treat as write.
    return !/=/.test(withoutTrailing);
  }
  return false;
}

function sqliteMissing(msg: string): boolean {
  return /ENOENT|not recognized|introuvable|command not found|cannot find the file/i.test(msg);
}

export class RunSqliteTool extends BaseTool<Args> {
  readonly name = 'run_sqlite';
  readonly description =
    'Exécute du SQL sur une base SQLite locale via le CLI `sqlite3` (sortie JSON). En lecture seule par défaut (refuse tout sauf SELECT/PRAGMA/EXPLAIN/WITH). Mets read_only=false pour autoriser les écritures.';
  readonly category = 'system' as const;
  readonly riskLevel = 'medium' as const;
  readonly requiresConfirmation = false;
  override readonly argsSchema = argsSchema;
  override readonly pathArgs = ['db_path'] as const;
  readonly schema = jsonSchemaFrom(argsSchema);

  async execute({ db_path, query, read_only }: Args): Promise<ToolResult> {
    if (hasDotCommand(query)) {
      return this.fail(
        'Commandes point du CLI sqlite3 (.shell, .system, .import…) refusées : seul le SQL est permis.',
      );
    }
    const fileAccess = sqliteFileAccess(query);
    if (fileAccess) {
      return this.fail(
        `${fileAccess} refusé : run_sqlite ne lit et n'écrit que la base indiquée, aucun autre fichier.`,
      );
    }
    if (db_path.startsWith('-')) {
      return this.fail('db_path invalide (ne peut pas commencer par « - »).');
    }
    if (read_only && !isReadOnlyQuery(query)) {
      return this.fail(
        'Requête refusée en mode lecture seule. Seuls SELECT/PRAGMA/EXPLAIN/WITH (une seule instruction) sont permis. Mets read_only=false pour écrire.',
      );
    }

    try {
      await access(db_path);
    } catch {
      return this.fail(`Base SQLite introuvable: ${db_path}`);
    }

    // -safe : le shell refuse ATTACH, les fonctions fichier et load_extension, quoi
    // que dise la garde ci-dessus. -readonly : la base elle-même, au niveau SQLite.
    const cliArgs = read_only
      ? ['-json', '-safe', '-readonly', db_path, query]
      : ['-json', '-safe', db_path, query];
    try {
      const { stdout } = await runProcess('sqlite3', cliArgs, {
        maxBuffer: 8_000_000,
      });
      const text = stdout.trim();
      let rows: unknown = text;
      if (text.length > 0) {
        try {
          rows = JSON.parse(text);
        } catch {
          /* keep raw text (e.g. write with no output) */
        }
      } else {
        rows = [];
      }
      return this.ok({
        db: db_path,
        readOnly: read_only,
        ...(Array.isArray(rows) ? { rowCount: rows.length } : {}),
        rows,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (sqliteMissing(msg)) {
        return this.fail(
          'CLI `sqlite3` introuvable. Installe-le (winget install SQLite.SQLite) ou ajoute-le au PATH.',
        );
      }
      if (safeModeUnsupported(msg)) {
        return this.fail(
          '`sqlite3` trop ancien : le mode sûr (-safe) demande la version 3.37 ou plus. Mets-le à jour (winget upgrade SQLite.SQLite).',
        );
      }
      if (blockedBySafeMode(msg)) {
        return this.fail(
          `Refusé par le mode sûr de sqlite3 : seule la base indiquée est lisible. (${msg})`,
        );
      }
      return this.fail(`Erreur SQLite: ${msg}`);
    }
  }
}
