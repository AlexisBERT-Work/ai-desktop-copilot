import { describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { RunSqliteTool } from './RunSqliteTool';
import { expectFail, expectOk } from '../base/testResult';

// Le vrai CLI `sqlite3`, s'il est installé (winget install SQLite.SQLite) : sinon,
// sauté. C'est lui qui dit si `-safe` ferme bien ce que la garde laisserait passer.
const hasSqlite = spawnSync('sqlite3', ['-version'], { encoding: 'utf8' }).status === 0;

describe.skipIf(!hasSqlite)('run_sqlite — vrai CLI sqlite3', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catdesk-sqlite-cli-'));
  const db = join(dir, 'base.db');
  spawnSync('sqlite3', [db, 'CREATE TABLE t(x); INSERT INTO t VALUES (1);']);
  writeFileSync(join(dir, 'secret.txt'), 'secret');
  const tool = new RunSqliteTool();

  it('SELECT simple et écriture explicite passent toujours', async () => {
    expectOk(await tool.run({ db_path: db, query: 'SELECT count(*) AS n FROM t' }));
    expectOk(await tool.run({ db_path: db, query: 'INSERT INTO t VALUES (2)', read_only: false }));
  });

  it('writefile échoue et ne crée aucun fichier', async () => {
    const target = join(dir, 'pwned.txt');
    expectFail(await tool.run({ db_path: db, query: `SELECT writefile('${target}', 'x')` }));
    expect(existsSync(target)).toBe(false);
  });

  it('readfile échoue', async () => {
    const res = await tool.run({
      db_path: db,
      query: `SELECT readfile('${join(dir, 'secret.txt')}') AS s`,
    });
    expectFail(res);
  });
});
