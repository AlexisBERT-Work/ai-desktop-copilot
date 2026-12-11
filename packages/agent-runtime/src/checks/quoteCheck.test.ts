import { describe, expect, it } from 'vitest';
import {
  extractQuotes,
  findUnsourcedQuotes,
  normalizeForQuote,
  quoteFound,
  quotesNotice,
} from './quoteCheck';

const ARTICLE = `Lors de sa conférence, la présidente a déclaré : « Nous n'avons jamais été aussi
proches d'un accord sur le climat. » Elle a ajouté que l'Europe "tiendra ses engagements
quoi qu'il arrive", avant de conclure : « C’est une étape historique pour notre continent. »`;

describe('extractQuotes', () => {
  it('prend les passages de 4 mots ou plus entre « », “ ” et " "', () => {
    expect(
      extractQuotes(
        'Elle dit « tout va très bien » et “rien ne bouge ici” puis "on verra bien demain".',
      ),
    ).toEqual(['tout va très bien', 'rien ne bouge ici', 'on verra bien demain']);
  });

  it('laisse les termes courts, les pouces et le code', () => {
    expect(extractQuotes('Active le « mode sombre » dans "Paramètres".')).toEqual([]);
    expect(extractQuotes('Un écran 27" et un autre 32" côte à côte.')).toEqual([]);
    expect(extractQuotes('Écris `console.log("bonjour à tous les amis")` puis lance.')).toEqual([]);
    expect(extractQuotes('```json\n{"message": "une phrase de plus de quatre mots"}\n```')).toEqual(
      [],
    );
  });

  it('coupe aux ellipses et vérifie chaque morceau', () => {
    expect(
      extractQuotes('« Nous ne lâcherons rien […] jusqu’à la dernière minute du match »'),
    ).toEqual(['Nous ne lâcherons rien', 'jusqu’à la dernière minute du match']);
  });
});

describe('normalizeForQuote / quoteFound', () => {
  it('ignore casse, apostrophes, ponctuation et retours à la ligne', () => {
    expect(normalizeForQuote('C’est  une ÉTAPE, historique !')).toBe("c'est une étape historique");
    const haystack = normalizeForQuote(ARTICLE);
    expect(quoteFound("nous n'avons jamais été aussi proches d'un accord", haystack)).toBe(true);
    expect(quoteFound("C'est une étape historique pour notre continent.", haystack)).toBe(true);
  });

  it('tolère une coquille dans une longue citation, pas une citation réécrite', () => {
    const haystack = normalizeForQuote(ARTICLE);
    expect(
      quoteFound("Nous n'avons jamais été aussi proche d'un accord sur le climat", haystack),
    ).toBe(true);
    expect(quoteFound('nous sommes enfin proches d’un accord sur le climat', haystack)).toBe(false);
  });

  it('lit une source arrivée en JSON (retours à la ligne et guillemets échappés)', () => {
    const json = JSON.stringify({
      text: 'Il a dit : "nous irons\njusqu\u2019au bout du\u00a0chemin"',
    });
    expect(json).toContain('\\n');
    expect(quoteFound('nous irons jusqu’au bout du chemin', normalizeForQuote(json))).toBe(true);
  });

  it('repère trois mots changés au milieu d’une longue citation', () => {
    const source = normalizeForQuote(
      'Nous allons investir dans les écoles, les hôpitaux et les transports de toutes les régions du pays dès le printemps prochain',
    );
    expect(
      quoteFound(
        'nous allons investir dans les écoles, les hôpitaux et les routes de quelques grandes villes du pays dès le printemps prochain',
        source,
      ),
    ).toBe(false);
  });

  it('ne prend pas un mot pour un autre qui le contient', () => {
    expect(quoteFound('il rend ses armes', normalizeForQuote('il prend ses armes demain'))).toBe(
      false,
    );
  });
});

describe('findUnsourcedQuotes — aucune mention à tort', () => {
  const sources = [ARTICLE];
  const fidèles = [
    'Selon elle, « nous n’avons jamais été aussi proches d’un accord sur le climat ».',
    'Elle promet que l’Europe « tiendra ses engagements quoi qu’il arrive ».',
    '« C’est une étape historique pour notre continent », conclut-elle.',
    'Elle parle d’une « étape historique » : le reste est à confirmer.',
    'Tu m’as demandé « résume la conférence de la présidente » : voici.',
    'Pas de citation ici, seulement un résumé neutre de la conférence.',
  ];
  for (const answer of fidèles) {
    it(`ne signale rien : ${answer.slice(0, 50)}`, () => {
      expect(
        findUnsourcedQuotes(answer, [...sources, 'résume la conférence de la présidente']),
      ).toEqual([]);
    });
  }

  it('signale une citation inventée ou réécrite, telle qu’écrite', () => {
    expect(
      findUnsourcedQuotes(
        'Elle a dit « l’Europe paiera ce qu’il faudra » et « tiendra ses engagements quoi qu’il arrive ».',
        sources,
      ),
    ).toEqual(['l’Europe paiera ce qu’il faudra']);
  });
});

describe('quotesNotice', () => {
  it('cite au plus deux passages, coupés', () => {
    expect(quotesNotice(['un deux trois quatre'])).toBe(
      '(Vérification : la citation « un deux trois quatre » ne figure pas mot pour mot dans les sources consultées, à vérifier.)',
    );
    const notice = quotesNotice(['a b c d', 'e f g h', 'i j k l', `${'mot '.repeat(30)}fin`]);
    expect(notice).toContain(
      'les citations « a b c d » et « e f g h » (et 2 autres) ne figurent pas',
    );
  });
});
