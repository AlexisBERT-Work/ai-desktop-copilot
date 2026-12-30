import { act, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ErrorEvent, TokenEvent } from '@catdesk/shared-types';
import { TAURI_EVENTS } from '@catdesk/shared-types';

const { listeners, invoke } = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
  invoke: vi.fn((): Promise<unknown> => Promise.resolve()),
}));

vi.mock('@tauri-apps/api/core', () => ({ invoke }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: (event: string, handler: (event: { payload: unknown }) => void) => {
    listeners.set(event, handler);
    return Promise.resolve(() => undefined);
  },
}));

import { useChatStore } from '../../features/chat/store/chatStore';
import { MessageList } from '../../features/chat/components/MessageList';
import { useTauriEvents } from './useTauriEvents';

const CONVERSATION = useChatStore.getState().activeConversationId;

// Les textes réels de l'agent, tels que les rend le bridge Rust.
const AGENT_ERRORS = [
  {
    name: 'Ollama arrêté',
    code: 'ERROR',
    message:
      "Ollama non disponible: fetch failed. Assurez-vous qu'Ollama tourne (http://127.0.0.1:11434).",
  },
  {
    name: 'MAX_ITERATIONS',
    code: 'MAX_ITERATIONS',
    message: "Limite d'itérations atteinte (10) : la réponse est incomplète.",
  },
  {
    name: 'INTERNAL',
    code: 'INTERNAL',
    message: "Problème interne de l'agent : base illisible",
  },
];

function fire(event: string, payload: unknown) {
  const listener = listeners.get(event);
  if (!listener) throw new Error(`Aucun listener pour ${event}`);
  act(() => listener({ payload }));
}

/** Envoie un message et rend l'id de la bulle assistant, encore vide. */
async function startRun(): Promise<string> {
  await act(() => useChatStore.getState().sendMessage('question', CONVERSATION));
  const { streamingMessageId } = useChatStore.getState();
  if (!streamingMessageId) throw new Error("Le run n'a pas démarré");
  return streamingMessageId;
}

function streamToken(messageId: string, token: string) {
  const event: TokenEvent = { conversationId: CONVERSATION, messageId, token };
  fire(TAURI_EVENTS.chatToken, event);
}

function failRun(messageId: string, code: string, message: string) {
  const event: ErrorEvent = { conversationId: CONVERSATION, messageId, code, message };
  fire(TAURI_EVENTS.chatError, event);
}

function bubble(messageId: string): string | undefined {
  return useChatStore.getState().messages[CONVERSATION]?.find(m => m.id === messageId)?.content;
}

/** Le rendu réel : « Erreur : » en gras, puis le message (dont l'URL devient un lien). */
function expectErrorParagraph(message: string) {
  const label = screen.getByText('Erreur :');
  expect(label.tagName).toBe('STRONG');
  expect(label.parentElement).toHaveTextContent(`Erreur : ${message}`);
}

beforeEach(() => {
  invoke.mockClear();
  listeners.clear();
  useChatStore.setState({
    messages: { [CONVERSATION]: [] },
    isStreaming: false,
    streamingMessageId: null,
    status: 'idle',
    activeTool: null,
  });
  Element.prototype.scrollIntoView = vi.fn();
  renderHook(() => useTauriEvents());
});

describe('useTauriEvents — chat:error écrit dans la bulle', () => {
  it.each(AGENT_ERRORS)('$name : bulle vide, le message est affiché', async ({ code, message }) => {
    render(<MessageList conversationId={CONVERSATION} />);
    const messageId = await startRun();

    failRun(messageId, code, message);

    expect(bubble(messageId)).toBe(`**Erreur :** ${message}`);
    expectErrorParagraph(message);
    expect(useChatStore.getState()).toMatchObject({
      isStreaming: false,
      streamingMessageId: null,
      status: 'error',
    });
  });

  it.each(AGENT_ERRORS)(
    '$name : réponse partielle, le texte déjà reçu reste devant',
    async ({ code, message }) => {
      render(<MessageList conversationId={CONVERSATION} />);
      const messageId = await startRun();
      streamToken(messageId, 'Voici le début');
      streamToken(messageId, ' de la réponse.\n');

      failRun(messageId, code, message);

      expect(bubble(messageId)).toBe(`Voici le début de la réponse.\n\n**Erreur :** ${message}`);
      expect(screen.getByText('Voici le début de la réponse.')).toBeInTheDocument();
      expectErrorParagraph(message);
    },
  );

  it('une bulle faite de blancs compte comme vide', async () => {
    const messageId = await startRun();
    streamToken(messageId, ' \n\n ');

    failRun(messageId, 'ERROR', 'Ollama non disponible');

    expect(bubble(messageId)).toBe('**Erreur :** Ollama non disponible');
  });

  // L'agent (AgentOrchestrator) écrit lui-même ces deux pannes avant l'étape `error`.
  it.each([
    {
      name: 'flux coupé',
      code: 'ERROR',
      message: 'Connexion à Ollama perdue (terminated).',
      shown: 'Début\n\n(Réponse interrompue : Connexion à Ollama perdue (terminated).)',
    },
    {
      name: 'réponse vide',
      code: 'EMPTY_ANSWER',
      message: "Je n'ai pas réussi à répondre.",
      shown: "Je n'ai pas réussi à répondre.",
    },
  ])("$name : déjà écrit par l'agent, pas répété", async ({ code, message, shown }) => {
    const messageId = await startRun();
    streamToken(messageId, shown);

    failRun(messageId, code, message);

    expect(bubble(messageId)).toBe(shown);
    expect(useChatStore.getState().status).toBe('error');
  });

  it('agent mort pendant le run : sans aucun id, le texte va dans la bulle en cours', async () => {
    const messageId = await startRun();
    streamToken(messageId, 'Début');

    // Payload de notify_run_lost : le Rust ne connaît pas les ids du run.
    fire(TAURI_EVENTS.chatError, {
      conversationId: '',
      code: 'AGENT_EXITED',
      message: "L'agent s'est arrêté pendant la réponse — il redémarre.",
    });

    expect(bubble(messageId)).toBe(
      "Début\n\n**Erreur :** L'agent s'est arrêté pendant la réponse — il redémarre.",
    );
    expect(useChatStore.getState().status).toBe('error');
  });

  it('messageId vide (step sans ids) : le texte va aussi dans la bulle en cours', async () => {
    const messageId = await startRun();

    failRun('', 'ERROR', 'Ollama non disponible');

    expect(bubble(messageId)).toBe('**Erreur :** Ollama non disponible');
  });

  it('après un Stop, une erreur tardive ne touche ni la bulle ni le statut', async () => {
    const messageId = await startRun();
    streamToken(messageId, 'Début');
    await act(() => useChatStore.getState().interrupt());

    failRun(messageId, 'INTERNAL', "Problème interne de l'agent : annulé");

    expect(bubble(messageId)).toBe('Début');
    expect(useChatStore.getState().status).toBe('interrupted');
  });

  it("une seconde erreur du même run n'ajoute rien", async () => {
    const messageId = await startRun();

    failRun(messageId, 'ERROR', 'première');
    failRun(messageId, 'INTERNAL', 'seconde');

    expect(bubble(messageId)).toBe('**Erreur :** première');
  });

  it("l'échec de l'envoi garde la même forme", async () => {
    invoke.mockRejectedValueOnce('agent non démarré');

    await act(() => useChatStore.getState().sendMessage('question', CONVERSATION));

    const assistant = useChatStore.getState().messages[CONVERSATION]?.at(-1);
    expect(assistant?.content).toBe('**Erreur :** agent non démarré');
    expect(useChatStore.getState().status).toBe('error');
  });
});
