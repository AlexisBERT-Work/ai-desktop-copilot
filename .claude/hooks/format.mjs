// Hook PostToolUse (Edit|Write) : formate le fichier que Claude vient d'écrire.
// Prettier pour le web et la config ; rustfmt pour le Rust, que lint-staged ne
// formate pas alors que la CI lance `cargo fmt --check`. Ne bloque jamais :
// toute erreur est avalée et le hook sort en 0.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const PRETTIER_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.css',
  '.yml',
  '.yaml',
]);

// Racine du monorepo qui contient le fichier (worktree compris) : c'est là que
// prettier trouve sa config et `.prettierignore`. Hors dépôt, on ne formate pas.
function findWorkspaceRoot(file) {
  let dir = path.dirname(file);
  for (;;) {
    if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// `node_modules/.bin/` est vide (pnpm isolé) : on résout le binaire depuis le
// paquet prettier installé à la racine.
function runPrettier(root, file) {
  const require = createRequire(path.join(root, 'package.json'));
  const pkgPath = require.resolve('prettier/package.json');
  const { bin } = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const binPath = path.join(path.dirname(pkgPath), typeof bin === 'string' ? bin : bin.prettier);
  spawnSync(process.execPath, [binPath, '--write', '--ignore-unknown', file], {
    cwd: root,
    stdio: 'ignore',
    timeout: 30_000,
  });
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const file = input?.tool_input?.file_path;
  if (typeof file !== 'string' || !existsSync(file)) return;
  const root = findWorkspaceRoot(path.resolve(file));
  if (!root) return;

  const ext = path.extname(file).toLowerCase();
  if (PRETTIER_EXTENSIONS.has(ext)) {
    runPrettier(root, file);
  } else if (ext === '.rs') {
    spawnSync('rustfmt', ['--edition', '2021', file], { stdio: 'ignore', timeout: 30_000 });
  }
}

try {
  main();
} catch {
  // Un formatage raté ne doit jamais bloquer l'édition.
}
process.exit(0);
