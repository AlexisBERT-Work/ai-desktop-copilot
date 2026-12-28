import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { StreamChunk } from '@catdesk/shared-types';
import { complete } from './completion';
import { OllamaClient, parseChatLine } from './OllamaClient';

describe('parseChatLine — flux NDJSON de /api/chat', () => {
  it('un token de contenu', () => {
    expect(parseChatLine('{"message":{"content":"Bon"},"done":false}')).toEqual([
      { type: 'token', content: 'Bon' },
    ]);
  });

  it('la ligne finale porte done + le nombre de tokens', () => {
    expect(parseChatLine('{"message":{"content":""},"done":true,"eval_count":42}')).toEqual([
      { type: 'done', totalTokens: 42 },
    ]);
  });

  it('la ligne finale porte aussi les tokens de prompt lus (prompt_eval_count)', () => {
    expect(parseChatLine('{"done":true,"eval_count":42,"prompt_eval_count":5321}')).toEqual([
      { type: 'done', totalTokens: 42, promptTokens: 5321 },
    ]);
  });

  it('un tool call garde ses arguments en OBJET (pas d’aller-retour en chaîne)', () => {
    const [chunk] = parseChatLine(
      '{"message":{"content":"","tool_calls":[{"function":{"name":"echo","arguments":{"x":1}}}]}}',
    );
    expect(chunk).toMatchObject({
      type: 'tool_call',
      toolCall: { type: 'function', function: { name: 'echo', arguments: { x: 1 } } },
    });
    expect(chunk?.type === 'tool_call' && chunk.toolCall.id.length > 0).toBe(true);
  });

  it('des arguments absents ou de type inattendu deviennent {}', () => {
    const [chunk] = parseChatLine(
      '{"message":{"tool_calls":[{"id":"c1","function":{"name":"echo","arguments":null}}]}}',
    );
    expect(chunk).toMatchObject({ toolCall: { id: 'c1', function: { arguments: {} } } });
  });

  it('ligne vide ou illisible : rien, sans lever', () => {
    expect(parseChatLine('')).toEqual([]);
    expect(parseChatLine('   ')).toEqual([]);
    expect(parseChatLine('{"message":{"cont')).toEqual([]);
  });

  it('une ligne `error` (génération cassée en route, Ollama 0.40.23) donne un chunk error', () => {
    expect(parseChatLine('{"error":"llama runner terminated"}')).toEqual([
      { type: 'error', error: 'Ollama a interrompu la génération (llama runner terminated).' },
    ]);
  });
});

describe('streamChat — un flux coupé ne passe jamais pour une réponse complète', () => {
  let server: Server | undefined;

  afterEach(async () => {
    server?.closeAllConnections();
    await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
    server = undefined;
  });

  /** Faux Ollama : un vrai serveur HTTP local, `answer` écrit le flux NDJSON. */
  async function ollama(answer: (res: ServerResponse) => void): Promise<OllamaClient> {
    const created = createServer((req, res) => {
      req.resume();
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      answer(res);
    });
    server = created;
    await new Promise<void>(resolve => created.listen(0, '127.0.0.1', resolve));
    const { port } = created.address() as AddressInfo;
    return new OllamaClient({ baseUrl: `http://127.0.0.1:${port}` });
  }

  async function chunksOf(client: OllamaClient, signal?: AbortSignal): Promise<StreamChunk[]> {
    const chunks: StreamChunk[] = [];
    const params = { model: 'm', messages: [], ...(signal ? { signal } : {}) };
    for await (const chunk of client.streamChat(params)) chunks.push(chunk);
    return chunks;
  }

  const TOKEN = '{"message":{"content":"Le code est"},"done":false}\n';

  it('erreur en cours de flux : le texte reçu, puis error, et rien après', async () => {
    const client = await ollama(res => res.end(`${TOKEN}{"error":"boom"}\n${TOKEN}`));
    expect(await chunksOf(client)).toEqual([
      { type: 'token', content: 'Le code est' },
      { type: 'error', error: 'Ollama a interrompu la génération (boom).' },
    ]);
  });

  it('flux fermé sans `done` : error', async () => {
    const client = await ollama(res => res.end(TOKEN));
    expect(await chunksOf(client)).toEqual([
      { type: 'token', content: 'Le code est' },
      { type: 'error', error: 'Ollama a fermé la connexion avant la fin de la réponse.' },
    ]);
  });

  it('une ligne finale sans retour à la ligne est lue : pas de fausse coupure', async () => {
    const client = await ollama(res => res.end(`${TOKEN}{"done":true,"eval_count":3}`));
    expect(await chunksOf(client)).toEqual([
      { type: 'token', content: 'Le code est' },
      { type: 'done', totalTokens: 3 },
    ]);
  });

  it('connexion rompue net : error en français', async () => {
    const client = await ollama(res => {
      res.write(TOKEN);
      setTimeout(() => res.destroy(), 20);
    });
    const last = (await chunksOf(client)).at(-1);
    expect(last).toMatchObject({ type: 'error' });
    expect(last?.type === 'error' && last.error).toContain('Connexion à Ollama perdue');
  });

  it('délai dépassé en cours de flux : dit comme tel, pas comme une connexion perdue', async () => {
    const client = await ollama(res => res.write(TOKEN));
    const chunks: StreamChunk[] = [];
    for await (const chunk of client.streamChat({ model: 'm', messages: [], timeoutMs: 300 })) {
      chunks.push(chunk);
    }
    expect(chunks.at(-1)).toEqual({
      type: 'error',
      error: 'Délai dépassé avant la fin de la réponse.',
    });
  });

  it('le bouton Stop reste silencieux', async () => {
    const controller = new AbortController();
    const client = await ollama(res => {
      res.write(TOKEN);
      setTimeout(() => controller.abort(), 20);
    });
    expect(await chunksOf(client, controller.signal)).toEqual([
      { type: 'token', content: 'Le code est' },
    ]);
  });

  it('complete() lève au lieu de rendre un texte tronqué (digest, faits extraits)', async () => {
    const client = await ollama(res => res.end(TOKEN));
    await expect(complete(client, 'm', 's', 'u')).rejects.toThrow('avant la fin');
  });
});
