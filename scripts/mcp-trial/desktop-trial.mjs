#!/usr/bin/env node
// Essai réel du pilotage de fenêtres par un serveur MCP (Plan H, point H3).
//
// Lance le VRAI agent (JSON-RPC sur stdin, comme le pont Rust) avec la
// déclaration `windows-mcp.json` de ce dossier, ouvre l'appli de chaque
// scénario, pose la question et note : outils appelés, confirmations, premier
// token, durée, réponse. Les confirmations sont accordées UNE FOIS, et
// seulement aux outils `mcp__windows__*` : tout autre outil qui demande un
// accord est refusé et compté.
//
//   node scripts/mcp-trial/desktop-trial.mjs [--model qwen3:14b] [--only 1,3]
//
// Prérequis : Ollama lancé, `windows-mcp` installé (uv tool install
// windows-mcp==0.9.1 --python 3.14). Les données de l'agent vont dans un
// dossier temporaire. L'agent clique et tape VRAIMENT dans les fenêtres ouvertes :
// ne pas toucher la souris pendant l'essai.

import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const MODEL = option('--model', process.env.CATDESK_MODEL || 'qwen3:14b');
const ONLY = option('--only', '').split(',').filter(Boolean).map(Number);
const here = dirname(fileURLToPath(import.meta.url));
const agentDir = join(here, '..', '..', 'packages', 'agent-runtime');
const sec = ms => `${(ms / 1000).toFixed(1)} s`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ps = command =>
  execFileSync('powershell', ['-NoProfile', '-Command', command], { stdio: 'ignore' });

/**
 * Bloc-notes sur un onglet NEUF : Windows 11 rouvre les onglets non enregistrés,
 * et l'agent ne doit jamais taper dans le texte de l'utilisateur. Chemin complet :
 * le `notepad` de Git (usr/bin) peut passer avant celui de Windows dans le PATH.
 */
const notepadNewTab = (thenKeys = '') =>
  ps(
    `Start-Process "$env:WINDIR\\System32\\notepad.exe"; Start-Sleep 2; $w = New-Object -ComObject WScript.Shell; $null = $w.AppActivate('Bloc-notes'); Start-Sleep 1; $w.SendKeys('^n'); Start-Sleep 1${thenKeys ? `; $w.SendKeys('${thenKeys}')` : ''}`,
  );

/** Les 5 scénarios du Plan H (AMELIORATIONS § 4, H3). */
const SCENARIOS = [
  {
    name: 'Bloc-notes : taper un texte',
    setup: () => notepadNewTab(),
    input: 'Dans le Bloc-notes qui est ouvert, tape exactement : Bonjour depuis CatDesk',
  },
  {
    name: 'Calculatrice : 12 × 7',
    setup: () => ps('Start-Process calc'),
    input:
      'Dans la Calculatrice ouverte, calcule 12 × 7 en cliquant sur ses boutons, puis dis-moi le résultat affiché.',
  },
  {
    name: 'Paramètres : ouvrir Bluetooth',
    setup: () => ps('Start-Process ms-settings:'),
    input:
      'Dans la fenêtre Paramètres de Windows, clique sur « Bluetooth et appareils » pour ouvrir cette page. Ne change aucun réglage.',
  },
  {
    name: '« Enregistrer sous » : nommer le fichier',
    setup: () => notepadNewTab('^+s'),
    input:
      'Une fenêtre « Enregistrer sous » est ouverte : écris essai-catdesk.txt dans le champ Nom du fichier, sans cliquer sur Enregistrer.',
  },
  {
    name: 'Table des caractères : cocher une case',
    setup: () => ps('Start-Process charmap'),
    input: 'Dans la Table des caractères ouverte, coche la case « Affichage avancé ».',
  },
];

// ─── Agent ─────────────────────────────────────────────────────────────────
const dataDir = mkdtempSync(join(tmpdir(), 'catdesk-mcp-trial-'));
const agent = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
  cwd: agentDir,
  env: {
    ...process.env,
    CATDESK_DATA_DIR: dataDir,
    CATDESK_MCP_CONFIG: join(here, 'windows-mcp.json'),
    CATDESK_PRESS_DIGEST: '0',
  },
  stdio: ['pipe', 'pipe', 'pipe'],
});

const logLines = [];
agent.stderr.setEncoding('utf8');
agent.stderr.on('data', d => logLines.push(...d.split('\n')));
const waitForLog = async (needle, ms = 120_000) => {
  const end = Date.now() + ms;
  while (!logLines.some(l => l.includes(needle))) {
    if (Date.now() > end) throw new Error(`journal : « ${needle} » jamais vu`);
    await sleep(100);
  }
};

const send = msg => agent.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
const pending = new Map();
let current = null;
let buffer = '';
agent.stdout.setEncoding('utf8');
agent.stdout.on('data', d => {
  buffer += d;
  const lines = buffer.split('\n');
  buffer = lines.pop() ?? '';
  for (const line of lines) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
      continue;
    }
    const p = msg.params ?? {};
    if (p.requestId && p.tool) {
      const ok = String(p.tool).startsWith('mcp__windows__');
      if (current) current[ok ? 'confirmations' : 'refused'].push(p.tool);
      send({
        method: 'permission.response',
        params: { requestId: p.requestId, granted: ok, scope: 'once' },
      });
      continue;
    }
    const step = p.step;
    if (!current || !step) continue;
    if (step.type === 'token') {
      current.first ||= Date.now();
      current.text += step.content ?? '';
    } else if (step.type === 'tool_start') {
      current.first ||= Date.now();
      current.tools.push(
        `${step.toolName.replace('mcp__windows__', '')}(${JSON.stringify(step.args).slice(0, 80)})`,
      );
    } else if (step.type === 'tool_result') {
      const res = step.result ?? {};
      current.outputs.push(JSON.stringify(res.data ?? res.error ?? '').length);
      if (res.success === false)
        current.errors.push(`${step.toolName}: ${String(res.error).slice(0, 160)}`);
    } else if (step.type === 'done') {
      current.done = step.content ?? '';
    } else if (step.type === 'tool_error' || step.type === 'tool_blocked') {
      current.errors.push(`${step.toolName}: ${String(step.error ?? step.reason).slice(0, 120)}`);
    }
  }
});

let nextId = 1;
const rpc = (method, params) => {
  const id = `trial-${nextId++}`;
  send({ id, method, params });
  return new Promise(resolve => pending.set(id, resolve));
};

await waitForLog('Agent Runtime ready');
await waitForLog('MCP server loaded');
console.log(`Agent prêt — modèle ${MODEL}, Windows-MCP chargé\n`);

const results = [];
for (const [i, sc] of SCENARIOS.entries()) {
  if (ONLY.length > 0 && !ONLY.includes(i + 1)) continue;
  sc.setup();
  await sleep(4000);
  current = {
    t0: Date.now(),
    first: 0,
    text: '',
    tools: [],
    outputs: [],
    errors: [],
    confirmations: [],
    refused: [],
  };
  await rpc('agent.process', {
    input: sc.input,
    conversationId: `trial-${i + 1}-${Date.now()}`,
    messageId: `m-${nextId}`,
    config: { model: MODEL, temperature: 0, maxIterations: 15 },
  });
  const r = { ...current, name: sc.name, total: Date.now() - current.t0 };
  current = null;
  results.push(r);
  console.log(
    `${i + 1}. ${sc.name} — ${sec(r.total)} (1er signe ${r.first ? sec(r.first - r.t0) : '-'})`,
  );
  console.log(`   outils : ${r.tools.join(' → ') || '(aucun)'}`);
  console.log(`   confirmations : ${r.confirmations.length}, refus : ${r.refused.join(', ') || 0}`);
  if (r.outputs.length) console.log(`   sorties : ${r.outputs.join(', ')} car.`);
  if (r.errors.length) console.log(`   erreurs : ${r.errors.join(' | ')}`);
  console.log(`   réponse : ${JSON.stringify((r.done ?? r.text).trim()).slice(0, 300)}\n`);
  await sleep(1500);
}

writeFileSync(join(tmpdir(), 'catdesk-mcp-trial.json'), JSON.stringify(results, null, 2));
agent.stdin.end();
await Promise.race([new Promise(resolve => agent.on('exit', resolve)), sleep(10_000)]);
agent.kill();
rmSync(dataDir, { recursive: true, force: true });
