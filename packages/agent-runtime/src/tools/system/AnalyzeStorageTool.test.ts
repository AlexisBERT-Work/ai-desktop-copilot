import { describe, expect, it } from 'vitest';
import { AnalyzeStorageTool } from './AnalyzeStorageTool';
import { expectFail, expectOk } from '../base/testResult';

describe('analyze_storage', () => {
  it('rend la mesure du sidecar telle quelle', async () => {
    const report = { disque: 'C:', libre_go: 188, postes: [] };
    const tool = new AnalyzeStorageTool(async () => report);
    expect(expectOk(await tool.run({})).data).toEqual(report);
  });

  it('ne transmet jamais un chemin, même si le modèle en invente un', async () => {
    const calls: unknown[] = [];
    const tool = new AnalyzeStorageTool(async (method, params) => {
      calls.push({ method, params });
      return {};
    });
    await tool.run({ path: 'C:/Users/Autre', dossier: 'D:/' });
    expect(calls).toEqual([{ method: 'system.analyze_storage', params: {} }]);
    expect(tool.schema.properties ?? {}).toEqual({});
  });

  it('traduit une panne du sidecar', async () => {
    const tool = new AnalyzeStorageTool(async () => {
      throw new Error('OCR timeout');
    });
    expect(expectFail(await tool.run({})).error).toMatch(/Mesure du disque impossible/);
  });

  it('lecture seule : risque faible, et la description écarte la suppression', () => {
    const tool = new AnalyzeStorageTool();
    expect(tool.riskLevel).toBe('low');
    expect(tool.description).toMatch(/Ne supprime rien/);
  });
});
