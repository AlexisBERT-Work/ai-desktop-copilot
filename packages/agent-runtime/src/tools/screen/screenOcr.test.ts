import { afterEach, describe, expect, it, vi } from 'vitest';
import { OcrSidecarClient } from '../../lib/ocrSidecar';
import type { OllamaClient } from '../../llm/OllamaClient';
import { expectFail, expectOk } from '../base/testResult';
import { DescribeScreenTool } from './DescribeScreenTool';
import { OcrRegionTool } from './OcrRegionTool';

const ZONES = {
  zones: [
    { position: 'au centre', text: 'Erreur\nFichier introuvable', confidence: 0.92 },
    { position: 'en bas à droite', text: 'Annuler', confidence: 0.91 },
  ],
  text: 'Erreur\nFichier introuvable\n\nAnnuler',
  confidence: 0.92,
};

function mockSidecar(handler: (method: string, params: Record<string, unknown>) => unknown) {
  const calls: { method: string; params: Record<string, unknown> }[] = [];
  vi.spyOn(OcrSidecarClient, 'get').mockReturnValue({
    call: vi.fn(async (method: string, params: Record<string, unknown>) => {
      calls.push({ method, params });
      return handler(method, params);
    }),
  } as unknown as OcrSidecarClient);
  return calls;
}

function visionLlm(
  chunks: ({ type: 'token'; content: string } | { type: 'error'; error: string })[],
) {
  return {
    async *streamChat() {
      for (const c of chunks) yield c;
    },
  } as unknown as OllamaClient;
}

afterEach(() => vi.restoreAllMocks());

const argsOcr = (raw: unknown) => new OcrRegionTool().argsSchema.parse(raw);
const argsDescribe = (raw: unknown) =>
  new DescribeScreenTool(visionLlm([]), 'minicpm-v').argsSchema.parse(raw);

describe('ocr_region', () => {
  it('ne renvoie plus la capture en base64 au modèle', async () => {
    mockSidecar(() => ({ text: 'Total TTC', confidence: 0.86, imageBase64: 'A'.repeat(150_000) }));
    const { data } = expectOk(await new OcrRegionTool().execute(argsOcr({})));
    expect(data).toEqual({ text: 'Total TTC', confidence: 0.86, charCount: 9, wordCount: 2 });
  });

  it('layout : demande les zones et ne double pas le texte', async () => {
    const calls = mockSidecar(() => ZONES);
    const { data } = expectOk(await new OcrRegionTool().execute(argsOcr({ layout: true })));
    expect(calls[0]?.params).toMatchObject({ layout: true, language: 'fra+eng' });
    expect(data).toEqual({ zones: ZONES.zones, confidence: 0.92 });
  });

  it('layout : garde l’avertissement de faible confiance', async () => {
    mockSidecar(() => ({ zones: [], text: '', confidence: 0, warning: 'ocr_low_confidence : …' }));
    const { data } = expectOk(await new OcrRegionTool().execute(argsOcr({ layout: true })));
    expect(data).toMatchObject({ zones: [], warning: 'ocr_low_confidence : …' });
  });
});

describe('describe_screen, repli OCR', () => {
  const sidecar = (method: string) =>
    method === 'screen.capture' ? { imageBase64: 'iVBOR' } : ZONES;

  it('garde la description du modèle de vision quand il répond', async () => {
    const calls = mockSidecar(sidecar);
    const tool = new DescribeScreenTool(
      visionLlm([{ type: 'token', content: 'A dialog.' }]),
      'minicpm-v',
    );
    const { data } = expectOk(await tool.execute(argsDescribe({})));
    expect(data).toMatchObject({ description: 'A dialog.', model: 'minicpm-v' });
    expect(calls.map(c => c.method)).toEqual(['screen.capture']);
  });

  it('modèle de vision absent : texte par zones, et dit ce qui n’a pas été vu', async () => {
    const calls = mockSidecar(sidecar);
    const tool = new DescribeScreenTool(
      visionLlm([{ type: 'error', error: 'model "minicpm-v" not found' }]),
      'minicpm-v',
    );
    const { data } = expectOk(await tool.execute(argsDescribe({ activeWindowOnly: true })));
    expect((data as Record<string, unknown>)['fallback']).toBe('ocr');
    expect((data as Record<string, unknown>)['zones']).toEqual(ZONES.zones);
    expect(String((data as Record<string, unknown>)['note'])).toContain(
      'Images, couleurs et icônes non vues',
    );
    expect(calls[1]).toMatchObject({
      method: 'ocr.capture_and_read',
      params: { layout: true, activeWindowOnly: true },
    });
  });

  it('réponse vide du modèle de vision : même repli', async () => {
    mockSidecar(sidecar);
    const tool = new DescribeScreenTool(visionLlm([{ type: 'token', content: '  ' }]), 'minicpm-v');
    const { data } = expectOk(await tool.execute(argsDescribe({})));
    expect((data as Record<string, unknown>)['fallback']).toBe('ocr');
  });

  it('échec des deux : un seul message qui dit les deux causes', async () => {
    mockSidecar(method => {
      if (method === 'screen.capture') return { imageBase64: 'iVBOR' };
      throw new Error('Tesseract introuvable');
    });
    const tool = new DescribeScreenTool(
      visionLlm([{ type: 'error', error: 'absent' }]),
      'minicpm-v',
    );
    const { error } = expectFail(await tool.execute(argsDescribe({})));
    expect(error).toContain('Modèle de vision indisponible');
    expect(error).toContain('Repli OCR impossible aussi');
  });
});
