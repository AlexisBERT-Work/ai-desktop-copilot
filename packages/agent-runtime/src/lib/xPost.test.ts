import { beforeEach, describe, expect, it, vi } from 'vitest';

// Aucun appel réseau : on observe ce que le module DEMANDE, et on rend les vraies
// formes de réponse de FxEmbed (relevées le 2026-12-11 sur /2/conversation/20).
const httpRequest = vi.fn();
vi.mock('./http', () => ({
  API_USER_AGENT: 'catdesk-agent/1.0',
  httpRequest: (...a: unknown[]) => httpRequest(...a),
}));

import {
  fetchXPost,
  MAX_REPLIES,
  MAX_REPLIES_WITH_LONG_TEXT,
  parseXStatusUrl,
  toPostView,
} from './xPost';

const author = { name: 'jack', screen_name: 'jack' };
const status = {
  type: 'status',
  url: 'https://x.com/jack/status/20',
  id: '20',
  text: 'just setting up my twttr',
  author,
  replies: 19258,
  reposts: 126106,
  likes: 325106,
  created_timestamp: 1142974214,
  views: null,
  community_note: null,
  replying_to: null,
  media: {},
};

function reply(i: number): Record<string, unknown> {
  return {
    id: `${1000 + i}`,
    text: `@jack Réponse numéro ${i} ${'x'.repeat(300)}`,
    author: { name: `Nom ${i}`, screen_name: `compte${i}` },
    likes: i,
    replying_to: { screen_name: 'jack', status: '20' },
  };
}

function respond(code: number, body: unknown): { status: number; text: string } {
  return { status: code, text: typeof body === 'string' ? body : JSON.stringify(body) };
}

beforeEach(() => {
  httpRequest.mockReset();
});

describe('parseXStatusUrl', () => {
  it("reconnaît les liens de post x.com et twitter.com, quelle qu'en soit la forme", () => {
    expect(parseXStatusUrl('https://x.com/jack/status/20')).toBe('20');
    expect(parseXStatusUrl('https://twitter.com/jack/status/20?s=20&t=abc')).toBe('20');
    expect(parseXStatusUrl('https://mobile.twitter.com/jack/status/20')).toBe('20');
    expect(parseXStatusUrl('https://www.x.com/jack/status/20/photo/1')).toBe('20');
    expect(parseXStatusUrl('https://x.com/i/web/status/1903151828050604200')).toBe(
      '1903151828050604200',
    );
    expect(parseXStatusUrl('https://twitter.com/jack/statuses/20')).toBe('20');
  });

  it("ignore ce qui n'est pas un post", () => {
    expect(parseXStatusUrl('https://x.com/jack')).toBeNull();
    expect(parseXStatusUrl('https://x.com/search?q=status')).toBeNull();
    expect(parseXStatusUrl('https://example.com/jack/status/20')).toBeNull();
    expect(parseXStatusUrl('https://x.com.evil.test/jack/status/20')).toBeNull();
    expect(parseXStatusUrl('pas une url')).toBeNull();
  });
});

describe('toPostView', () => {
  it('garde auteur, date, texte et compteurs', () => {
    const v = toPostView('https://x.com/jack/status/20', status);
    expect(v.author).toBe('jack (@jack)');
    expect(v.date).toBe('2006-03-21T20:50:14.000Z');
    expect(v.text).toBe('just setting up my twttr');
    expect(v.stats).toEqual({ replies: 19258, reposts: 126106, likes: 325106 });
    expect(v.replies_note).toContain('non lues');
  });

  it('résume médias, citation et note de communauté sans URL', () => {
    const v = toPostView('u', {
      ...status,
      quote: { text: 'post cité', author: { name: 'A', screen_name: 'a' } },
      community_note: { text: 'Contexte ajouté' },
      media: {
        all: [
          { type: 'photo', url: 'https://pbs.twimg.com/x.jpg', altText: 'un chat' },
          { type: 'video', duration: 109.383, url: 'https://video.twimg.com/v.mp4' },
          { type: 'gif', duration: 0 },
        ],
      },
    });
    expect(v.quote).toEqual({ author: 'A (@a)', text: 'post cité' });
    expect(v.community_note).toBe('Contexte ajouté');
    expect(v.media).toEqual(['photo : « un chat »', 'vidéo (1 min 49 s)', 'gif']);
    expect(JSON.stringify(v)).not.toContain('twimg.com');
  });

  it('lit un article X, dont le texte est en blocs, et dit qui a reposté', () => {
    const v = toPostView('u', {
      ...status,
      text: '',
      reposted_by: { screen_name: 'NASA' },
      article: {
        title: 'Titre de l’article',
        content: {
          blocks: [
            { type: 'unstyled', text: 'Premier paragraphe.' },
            { type: 'unordered-list-item', text: 'Un point' },
            { type: 'unstyled', text: '' },
          ],
        },
      },
    });
    expect(v.article_title).toBe('Titre de l’article');
    expect(v.text).toBe('Premier paragraphe.\n- Un point');
    expect(v.reposted_by).toBe('@NASA');
  });

  it('lit la v1 (retweets) comme la v2 (reposts)', () => {
    const v1 = { ...status, reposts: undefined, retweets: 42 };
    expect(toPostView('u', v1).stats.reposts).toBe(42);
  });

  it('borne les réponses, retire les @ de tête et dit combien ont été lues', () => {
    const replies = Array.from({ length: 33 }, (_, i) => reply(i));
    const v = toPostView('u', status, { thread: [status], replies });
    expect(v.replies).toHaveLength(MAX_REPLIES);
    expect(v.replies?.[0]?.text.startsWith('Réponse numéro 0')).toBe(true);
    expect(v.replies?.[0]?.text.length).toBeLessThanOrEqual(160);
    expect(v.replies_note).toContain('20 réponses lues sur 19258');
    expect(v.thread).toBeUndefined();
  });

  it("garde la suite d'un fil de l'auteur", () => {
    const suite = { ...status, id: '21', text: 'suite du fil' };
    const replies = Array.from({ length: 33 }, (_, i) => reply(i));
    const longue = toPostView('u', status, { thread: [status, suite], replies });
    expect(longue.replies).toHaveLength(MAX_REPLIES_WITH_LONG_TEXT);
    const v = toPostView('u', status, { thread: [status, suite], replies: [] });
    expect(v.thread).toEqual(['jack (@jack) : suite du fil']);
    expect(v.replies_note).toBe('Aucune réponse visible.');
  });
});

describe('fetchXPost', () => {
  it('lit la conversation en un seul appel quand FxEmbed répond', async () => {
    httpRequest.mockResolvedValueOnce(
      respond(200, { code: 200, status, thread: [status], replies: [reply(1)] }),
    );
    const r = await fetchXPost('https://x.com/jack/status/20', '20');
    expect(r.ok).toBe(true);
    expect(httpRequest).toHaveBeenCalledTimes(1);
    expect(httpRequest.mock.calls[0]?.[0]).toBe('https://api.fxtwitter.com/2/conversation/20');
    if (r.ok) expect(r.post.replies).toHaveLength(1);
  });

  it('dit « introuvable » sur un post supprimé, sans essayer ailleurs', async () => {
    httpRequest.mockResolvedValueOnce(
      respond(404, { status: null, thread: null, author: null, code: 404 }),
    );
    const r = await fetchXPost('u', '99999999999999999999');
    expect(r).toMatchObject({ ok: false, reason: 'not_found' });
    expect(httpRequest).toHaveBeenCalledTimes(1);
  });

  it('dit « non lisible » sur un compte protégé', async () => {
    httpRequest.mockResolvedValueOnce(respond(401, { code: 401, message: 'PRIVATE_TWEET' }));
    expect(await fetchXPost('u', '5')).toMatchObject({ ok: false, reason: 'private' });
  });

  it('se replie sur la v1 quand la v2 tombe', async () => {
    httpRequest
      .mockRejectedValueOnce(new Error('ETIMEDOUT'))
      .mockResolvedValueOnce(respond(502, '<html>Bad gateway</html>'))
      .mockResolvedValueOnce(respond(200, { code: 200, message: 'OK', tweet: status }));
    const r = await fetchXPost('u', '20');
    expect(r.ok).toBe(true);
    expect(httpRequest.mock.calls.map(c => c[0])).toEqual([
      'https://api.fxtwitter.com/2/conversation/20',
      'https://api.fxtwitter.com/2/status/20',
      'https://api.fxtwitter.com/status/20',
    ]);
  });

  it('dit que FxEmbed ne répond pas quand tout échoue', async () => {
    httpRequest.mockRejectedValue(new Error('ENOTFOUND'));
    const r = await fetchXPost('u', '20');
    expect(r).toMatchObject({ ok: false, reason: 'unavailable' });
    if (!r.ok) expect(r.message).toContain('browser_navigate');
  });
});
