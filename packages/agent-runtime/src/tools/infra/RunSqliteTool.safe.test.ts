import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

// Le vrai CLI n'est pas lancé : on observe ce que l'outil DEMANDE à runProcess.
const runProcess = vi.fn();
vi.mock('../../lib/runProcess', () => ({ runProcess: (...a: unknown[]) => runProcess(...a) }));

import { RunSqliteTool, sqlCodeOnly, sqliteFileAccess } from './RunSqliteTool';
import { expectFail, expectOk } from '../base/testResult';

const dbPath = join(mkdtempSync(join(tmpdir(), 'catdesk-sqlite-')), 'base.db');
writeFileSync(dbPath, '');

beforeEach(() => {
  runProcess.mockReset();
  runProcess.mockResolvedValue({ stdout: '[{"n":1}]', stderr: '' });
});

describe('sqliteFileAccess — fonctions fichier du shell sqlite3', () => {
  it('repère les fonctions qui lisent ou écrivent hors de la base', () => {
    expect(sqliteFileAccess("SELECT writefile('C:/x.bat', 'calc')")).toBe('writefile()');
    expect(sqliteFileAccess("SELECT length(readfile('C:/secret.txt'))")).toBe('readfile()');
    expect(sqliteFileAccess("SELECT load_extension('evil.dll')")).toBe('load_extension()');
    expect(sqliteFileAccess("SELECT name FROM fsdir('C:/Users')")).toBe('fsdir()');
    expect(sqliteFileAccess("SELECT * FROM zipfile('a.zip')")).toBe('zipfile()');
    expect(sqliteFileAccess("SELECT edit('x', 'notepad')")).toBe('edit()');
  });

  it('les voit malgré la casse, un identifiant cité ou un commentaire', () => {
    expect(sqliteFileAccess("SELECT WriteFile ('x', 'y')")).toBe('writefile()');
    expect(sqliteFileAccess("SELECT \"writefile\"('x', 'y')")).toBe('writefile()');
    expect(sqliteFileAccess("SELECT [readfile]('x')")).toBe('readfile()');
    expect(sqliteFileAccess("SELECT writefile/* rien */('x', 'y')")).toBe('writefile()');
  });

  it("un « -- » dans une chaîne ne cache pas l'appel qui suit", () => {
    expect(sqliteFileAccess("SELECT '--', writefile('x', 'y')")).toBe('writefile()');
    expect(sqliteFileAccess("SELECT '/*', readfile('x') -- */")).toBe('readfile()');
    expect(sqliteFileAccess("SELECT \"a--b\", writefile('x', 'y')")).toBe('writefile()');
  });

  it('refuse ATTACH et VACUUM INTO, qui ouvrent ou écrivent un autre fichier', () => {
    expect(sqliteFileAccess("ATTACH 'C:/autre.db' AS o")).toBe('ATTACH');
    expect(sqliteFileAccess("SELECT 1; ATTACH DATABASE 'x' AS y")).toBe('ATTACH');
    expect(sqliteFileAccess("VACUUM INTO 'C:/Startup/copie.db'")).toBe('VACUUM INTO');
  });

  it('laisse passer le SQL ordinaire, même quand un mot ressemble', () => {
    expect(sqliteFileAccess('SELECT * FROM users')).toBeNull();
    expect(sqliteFileAccess('SELECT edit, readfile FROM journal')).toBeNull();
    expect(sqliteFileAccess("SELECT * FROM notes WHERE t = 'writefile(x)'")).toBeNull();
    expect(sqliteFileAccess("SELECT * FROM t -- writefile('x')")).toBeNull();
    expect(sqliteFileAccess('SELECT attachment FROM mails')).toBeNull();
    expect(sqliteFileAccess('VACUUM')).toBeNull();
  });

  it('sqlCodeOnly vide les chaînes et garde les noms cités', () => {
    expect(sqlCodeOnly("SELECT 'it''s' AS \"col\" -- fin")).toBe("SELECT '' AS  col   ");
  });
});

describe('run_sqlite — appel du CLI', () => {
  const tool = new RunSqliteTool();

  it('refuse writefile en lecture seule, sans lancer le CLI', async () => {
    const res = await tool.run({ db_path: dbPath, query: "SELECT writefile('C:/x.bat', 'calc')" });
    expect(expectFail(res).error).toContain('writefile() refusé');
    expect(runProcess).not.toHaveBeenCalled();
  });

  it('refuse readfile même avec read_only=false', async () => {
    const res = await tool.run({
      db_path: dbPath,
      query: "INSERT INTO t SELECT readfile('C:/secret.txt')",
      read_only: false,
    });
    expect(expectFail(res).error).toContain('readfile() refusé');
    expect(runProcess).not.toHaveBeenCalled();
  });

  it('lance toujours le shell en mode sûr, et -readonly en lecture seule', async () => {
    expectOk(await tool.run({ db_path: dbPath, query: 'SELECT 1 AS n' }));
    expect(runProcess).toHaveBeenLastCalledWith(
      'sqlite3',
      ['-json', '-safe', '-readonly', dbPath, 'SELECT 1 AS n'],
      expect.anything(),
    );
    expectOk(
      await tool.run({ db_path: dbPath, query: 'INSERT INTO t VALUES (1)', read_only: false }),
    );
    expect(runProcess).toHaveBeenLastCalledWith(
      'sqlite3',
      ['-json', '-safe', dbPath, 'INSERT INTO t VALUES (1)'],
      expect.anything(),
    );
  });

  it('dit quoi faire quand le sqlite3 installé ne connaît pas -safe', async () => {
    runProcess.mockRejectedValue(new Error('sqlite3: Error: unknown option: -safe'));
    const res = await tool.run({ db_path: dbPath, query: 'SELECT 1' });
    expect(expectFail(res).error).toContain('3.37');
  });

  it('traduit un refus du mode sûr', async () => {
    runProcess.mockRejectedValue(new Error('Parse error: not authorized'));
    const res = await tool.run({ db_path: dbPath, query: 'SELECT 1' });
    expect(expectFail(res).error).toContain('mode sûr');
  });
});
