// Hook Stop : si des .ts/.tsx ont changé dans la copie de travail, lance le
// typecheck avant de laisser Claude s'arrêter. En échec, renvoie la fin de la
// sortie sur stderr et sort en 2 : Claude reprend la main pour corriger.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const TAIL_LINES = 60;
// Le hook a 240 s (settings.json) : on garde de la marge pour sortir proprement.
const TYPECHECK_TIMEOUT_MS = 220_000;

function git(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : null;
}

function changedTypeScriptFiles(root) {
  // `-uall` : un .ts neuf dans un dossier neuf n'apparaîtrait sinon que sous le nom du dossier.
  const status = git(root, ['status', '--porcelain', '-uall']);
  if (!status) return [];
  return status
    .split('\n')
    .map(line => line.slice(3).split(' -> ').pop().replace(/^"|"$/g, ''))
    .filter(file => /\.tsx?$/.test(file));
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  if (input.stop_hook_active) return 0;

  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const root = git(cwd, ['rev-parse', '--show-toplevel'])?.trim();
  if (!root || changedTypeScriptFiles(root).length === 0) return 0;

  const result = spawnSync('pnpm type-check --output-logs=errors-only', {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: TYPECHECK_TIMEOUT_MS,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  });
  if (result.error) {
    // Délai dépassé ou pnpm introuvable : on ne bloque pas Claude pour ça.
    process.stderr.write(`Typecheck non lancé ou interrompu : ${result.error.message}\n`);
    return 0;
  }
  if (result.status === 0) return 0;

  const output = `${result.stdout}\n${result.stderr}`.trimEnd().split(/\r?\n/);
  process.stderr.write(
    `pnpm type-check échoue sur les fichiers modifiés. Corrige avant de terminer :\n` +
      `${output.slice(-TAIL_LINES).join('\n')}\n`,
  );
  return 2;
}

let code = 0;
try {
  code = main();
} catch {
  code = 0;
}
process.exit(code);
