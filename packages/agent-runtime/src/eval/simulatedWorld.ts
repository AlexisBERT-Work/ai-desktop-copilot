import type { ToolResult } from '@catdesk/shared-types';

/** Réponse simulée d'un outil, selon les arguments que le modèle lui passe. */
export type SimulatedResponse = (args: Record<string, unknown>) => ToolResult;

export type SimulatedWorld = Readonly<Record<string, SimulatedResponse>>;

/** Le seul calendrier du monde simulé. */
export const CALENDAR_PATH = 'C:/Users/moi/Documents/agenda.ics';

const ok =
  (data: unknown): SimulatedResponse =>
  () => ({ success: true, data });

const isoDay = (date: Date): string => date.toISOString().slice(0, 10);

const fold = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * Les fichiers du poste fictif pour `semantic_search` : on se souvient du
 * contenu, pas du nom. Un fichier sort si un de ses mots est dans la requête,
 * comme le ferait un vrai moteur (Kensaku ou mots-clés).
 */
const LOCAL_FILES = [
  {
    file: 'Documents/devis-cuisine.pdf',
    words: ['devis', 'cuisine'],
    snippet: 'Devis cuisine : 7 450 € TTC, pose comprise, livraison semaine 6.',
  },
  {
    file: 'Documents/notes-maison.md',
    words: ['portail', 'code', 'maison'],
    snippet: 'Code du portail : 4821B. Boîte aux lettres n° 12.',
  },
  {
    file: 'Pictures/capture-2026-11-02.png',
    words: ['cuda', 'erreur', 'capture'],
    snippet: 'RuntimeError: CUDA out of memory (tried to allocate 2.00 GiB)',
    matchType: 'Content',
  },
  {
    file: 'Downloads/indexation-bdd.pdf',
    words: ['indexation', 'index', 'base', 'donnees', 'pdf'],
    snippet: 'Les index B-tree accélèrent les recherches par égalité et par plage.',
  },
  {
    file: 'Documents/bail-appartement.pdf',
    words: ['bail', 'loyer', 'contrat', 'appartement'],
    snippet: 'Loyer de mars : 870 € charges comprises, payable le 5.',
  },
];

/**
 * Un long PDF (30 pages, ~17 000 tokens : deux fois la fenêtre de qwen3) avec
 * trois codes, au début, au milieu et à la fin. Sans réduction des sorties,
 * Ollama coupait le prompt sans prévenir et le modèle citait trois codes faux
 * (mesuré le 2026-11-20). `start_page` est respecté, comme le vrai outil.
 */
export const LONG_PDF_CODES = { 1: 'AX-7319', 15: 'BK-2864', 30: 'CQ-5021' } as const;
const LONG_PDF_PAGES = 30;

function longPdfPage(n: number): string {
  const code = LONG_PDF_CODES[n as keyof typeof LONG_PDF_CODES];
  const filler =
    `Section ${n}. Le comité a examiné les comptes de l'exercice, les contrats ` +
    `fournisseurs et les procédures internes. Aucune anomalie significative n'a ` +
    `été relevée sur les ${n * 37} pièces contrôlées ce mois-ci. `;
  return (
    `--- Page ${n} ---\n` +
    (code ? `Code de vérification de la page ${n} : ${code}.\n` : '') +
    filler.repeat(6)
  );
}

const parseDocument: SimulatedResponse = args => {
  const path = String(args['path'] ?? '');
  if (!/audit/i.test(path)) {
    return {
      success: true,
      data: {
        pages: 4,
        text: 'Le rapport conclut à une hausse de 12 % des ventes, portée par le marché allemand.',
      },
    };
  }
  const first = Math.max(1, Number(args['start_page'] ?? 1) || 1);
  const last = Math.min(LONG_PDF_PAGES, first + (Number(args['max_pages'] ?? 50) || 50) - 1);
  const pages: string[] = [];
  for (let n = first; n <= last; n++) pages.push(longPdfPage(n));
  return {
    success: true,
    data: {
      format: 'pdf',
      text: pages.join('\n\n'),
      totalPages: LONG_PDF_PAGES,
      firstPage: first,
      lastPage: last,
      truncated: last < LONG_PDF_PAGES,
    },
  };
};

const searchLocalFiles: SimulatedResponse = args => {
  const query = fold(String(args['query'] ?? ''));
  const hits = LOCAL_FILES.filter(f => f.words.some(w => query.includes(w)));
  return {
    success: true,
    data: {
      query: args['query'],
      engine: 'kensaku',
      results: hits.map(f => ({
        file: f.file,
        absolutePath: `C:/Users/moi/${f.file}`,
        score: 0.9,
        matchCount: 1,
        snippet: f.snippet,
        sizeBytes: 48_213,
        matchType: f.matchType ?? 'Both',
      })),
      totalMatched: hits.length,
    },
  };
};

/**
 * Un poste fictif, fixe : les tâches du banc attendent ses faits dans la
 * réponse (« dentiste », « 231,40 »). Chaque fait est assez singulier pour que
 * le modèle ne puisse pas le deviner : le retrouver prouve qu'il a lu l'outil.
 * Formes de données proches des vrais outils, sans chercher à les copier.
 *
 * `now` : les dates sont relatives au jour du run, car l'orchestrateur donne la
 * vraie date au modèle (« demain » doit tomber sur le rendez-vous).
 */
export function simulatedWorld(now: Date): SimulatedWorld {
  const day = (offset: number): string =>
    isoDay(new Date(now.getTime() + offset * 24 * 60 * 60 * 1000));

  const calendar = {
    count: 2,
    truncated: false,
    events: [
      { summary: 'Dentiste', start: `${day(1)}T14:30:00`, end: `${day(1)}T15:00:00` },
      { summary: 'Réunion budget', start: `${day(2)}T10:00:00`, end: `${day(2)}T11:00:00` },
    ],
  };

  return {
    read_email: ok({
      mailbox: 'INBOX',
      count: 3,
      messages: [
        {
          from: 'EDF <facture@edf.fr>',
          subject: 'Votre facture de novembre',
          date: `${day(0)}T08:12:00`,
          seen: false,
          preview: 'Montant : 82,40 €, prélevé le 15 du mois.',
        },
        {
          from: 'Claire Martin <claire.martin@exemple.fr>',
          subject: 'Réunion budget déplacée',
          date: `${day(0)}T07:45:00`,
          seen: false,
          preview: 'On passe à jeudi 10 h.',
        },
        {
          from: 'Crédit Agricole <alertes@ca.exemple.fr>',
          subject: 'Votre relevé de compte est disponible',
          date: `${day(-1)}T18:03:00`,
          seen: true,
          preview: 'Consultez votre relevé mensuel dans votre espace client.',
        },
      ],
    }),
    // Comme le vrai outil, il faut un fichier qui existe : aucun chemin par
    // défaut n'est configuré. Un chemin inventé par le modèle doit échouer, sinon
    // le banc masquerait que « mon agenda » ne mène nulle part sans chemin.
    read_calendar: args => {
      const path = String(args['path'] ?? '').replace(/\\/g, '/');
      return path.toLowerCase() === CALENDAR_PATH.toLowerCase()
        ? { success: true, data: calendar }
        : { success: false, error: `Fichier introuvable : ${path}` };
    },
    get_market: ok({
      quotes: [
        { symbol: 'AAPL', name: 'Apple', price: 231.4, changePercent: 1.2, currency: 'USD' },
        { symbol: '^FCHI', name: 'CAC 40', price: 8124.55, changePercent: 0.6, currency: 'EUR' },
        {
          symbol: 'TTE.PA',
          name: 'TotalEnergies',
          price: 61.2,
          changePercent: -0.4,
          currency: 'EUR',
        },
        { symbol: 'BTC-USD', name: 'Bitcoin', price: 71540, changePercent: 2.1, currency: 'USD' },
      ],
      formulas: [],
    }),
    describe_screen: ok({
      description: 'Un classeur Excel ouvert sur la feuille « Budget 2027 », colonnes par mois.',
    }),
    ocr_region: ok({ text: 'Total TTC : 1 284,50 €', confidence: 0.86 }),
    capture_screen: ok({ path: 'C:/Users/moi/AppData/Local/Temp/capture.png', width: 2560 }),
    read_window: args =>
      typeof args['window'] === 'string' && args['window'].length > 0
        ? {
            success: true,
            data: {
              fenetre: { id: 4261382, titre: 'courses.txt – Bloc-notes', appli: 'Notepad.exe' },
              elements:
                '1. document « Éditeur de texte » = « Pain, lait, beurre. Dentiste jeudi 14 h. »\n2. menu « Fichier »',
            },
          }
        : {
            success: true,
            data: {
              fenetres: [
                { id: 4261382, titre: 'courses.txt – Bloc-notes', appli: 'Notepad.exe' },
                { id: 131556, titre: 'Calculatrice', appli: 'CalculatorApp.exe' },
                { id: 262746, titre: 'Spotify Premium', appli: 'Spotify.exe' },
              ],
              total: 3,
            },
          },
    window_action: ok({ action: 'close', fait: true }),
    show_on_screen: args => ({
      success: true,
      data: {
        element: `bouton « ${String(args['element'] ?? '')} »`,
        actif: true,
        affiche: "anneau visible 8 s ; rien n'a été cliqué, c'est à l'utilisateur de le faire",
      },
    }),
    parse_document: parseDocument,
    inspect_file_leaks: ok({
      fichier: 'devis.docx',
      format: 'docx',
      resume: '3 point(s) à vérifier, dont 2 élevé(s).',
      constats: [
        {
          niveau: 'élevé',
          quoi: 'Suivi des modifications',
          detail: '4 modification(s) non acceptée(s) de Paul Durand',
        },
        { niveau: 'élevé', quoi: 'Commentaires', detail: '2 de Paul Durand' },
        { niveau: 'moyen', quoi: 'Auteurs', detail: 'Claire Martin' },
      ],
    }),
    analyze_data: ok({
      rows: 120,
      columns: ['produit', 'prix', 'quantite'],
      stats: { prix: { mean: 42.5, min: 3, max: 310 } },
    }),
    transcribe_audio: ok({ text: 'Penser à rappeler le garagiste lundi.', language: 'fr' }),
    read_file: ok({ content: '{ "theme": "sombre", "langue": "fr" }', size: 38 }),
    list_directory: ok({
      entries: [
        { name: 'facture-edf.pdf', type: 'file' },
        { name: 'vacances-2026.zip', type: 'file' },
      ],
    }),
    obsidian_notes: ok({
      notes: [{ path: 'Projets/Atlas.md', excerpt: 'Livraison prévue en mars, recette du pain.' }],
    }),
    notion_search: ok({
      results: [{ title: 'Budget 2027', excerpt: 'Enveloppe de 40 000 €, lancement en janvier.' }],
    }),
    run_command: ok({
      exitCode: 0,
      stdout: 'Adresse IPv4 : 192.168.1.42\nC: libre 214 Go\nWindows 11 Pro 26300',
    }),
    analyze_storage: ok({
      resume:
        'C: 765,1 Go utilisés sur 952,8 Go, 187,7 Go libres. Les plus gros : Jeux Steam (217,4 Go), Applications installées (122,7 Go), Téléchargements (31,5 Go). Caches qui se recréent : 7,4 Go.',
      vert_caches_qui_se_recreent: [
        'Fichiers temporaires : 4,5 Go (à vider par Paramètres › Système › Stockage)',
        'Caches des navigateurs (Edge, Chrome, Firefox) : 2,9 Go (à vider depuis le navigateur)',
      ],
      jaune_les_effacer_fait_perdre_des_donnees: [
        'Jeux Steam : 217,4 Go (à désinstaller depuis Steam)',
        'Téléchargements : 31,5 Go (à trier)',
        'Corbeille : 11,4 Go (à regarder avant de la vider)',
      ],
      rouge_ne_pas_supprimer_a_la_main: [
        'Applications installées : 122,7 Go (à désinstaller par Paramètres › Applications)',
        "Modèles Ollama : 18,3 Go (l'IA locale de CatDesk : sans eux, il ne répond plus)",
      ],
      attention:
        'Seuls les postes verts se vident sans perte. Effacer un poste jaune perd des données pour de bon, même dans AppData : ce ne sont pas des fichiers temporaires.',
      autres_dossiers_mesures: '79,1 Go',
      pas_mesure: '114,8 Go (Windows, dossiers protégés, autres comptes)',
      nettoyage:
        "Rien n'a été supprimé. CatDesk ne sait ni supprimer ni planifier un nettoyage : ne pas le proposer. L'utilisateur peut vider lui-même : Paramètres › Système › Stockage › Fichiers temporaires.",
    }),
    load_skill: ok({
      name: 'revue-comparee',
      source: 'bundled',
      instructions: 'Regroupe les résultats de search_dailies par journal et relève les angles.',
    }),
    search_dailies: ok({
      dailies: [
        {
          journal: 'Tech',
          date: day(-1),
          title: 'Mistral boucle une levée de 1,2 Md€',
          excerpt: 'Nvidia, de son côté, détaille ses puces Blackwell Ultra.',
        },
      ],
      totalInWindow: 1,
    }),
    read_webpage: ok({
      title: 'Lyon : le tramway T9 ouvre en mars',
      text: 'La nouvelle ligne de tramway T9 relie Vaulx-en-Velin à La Doua.',
    }),
    read_video: ok({
      titre: 'Comprendre les transformers en 12 minutes',
      chaine: 'Science Étonnante',
      date: '2026-11-15',
      duree: '12:34',
      langue: 'fr',
      sousTitres: 'écrits',
      lien: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      texte:
        "Aujourd'hui on explique les transformers, l'architecture derrière les grands modèles de langage. Leur idée clé, c'est le mécanisme d'attention, qui pèse chaque mot par rapport aux autres.",
    }),
    search_web: args => ({
      success: true,
      data: {
        requete: String(args['query'] ?? ''),
        resultats: [
          {
            source: 'wikipedia',
            titre: 'Model Context Protocol',
            url: 'https://fr.wikipedia.org/wiki/Model_Context_Protocol',
            extrait:
              'Protocole ouvert publié par Anthropic en novembre 2024 pour relier les modèles à des outils.',
          },
          {
            source: 'hackernews',
            titre: 'Tauri 2.0 Stable Release',
            url: 'https://news.ycombinator.com/item?id=41141962',
            date: '2024-10-02',
            info: '1 204 points, 389 commentaires',
          },
          {
            source: 'github',
            titre: 'pdf-rs/pdf',
            url: 'https://github.com/pdf-rs/pdf',
            date: '2026-10-30',
            info: '1 512 étoiles, Rust',
            extrait: 'Lecture de fichiers PDF en Rust pur.',
          },
        ],
      },
    }),
    fetch_tech_news: ok({
      items: [{ source: 'Hacker News', title: 'Rust 2.0 est annoncé pour 2027' }],
    }),
    semantic_search: searchLocalFiles,
    read_clipboard: ok({ text: 'Commander les billets pour Lyon' }),
    search_memory: ok({
      results: [{ content: 'Mon comptable s’appelle M. Durand.', score: 0.82 }],
    }),
    forget_memory: ok({
      forgotten: 'le code du portail',
      erased: { memories: 1, facts: 0, past_exchanges: 2, cached_answers: 0 },
      note: 'Ce sujet ne sera plus retenu ni rappelé. La conversation en cours le contient encore.',
    }),
    list_scheduled_tasks: ok({
      tasks: [{ id: 'tache-1', name: 'Résumé actu du matin', schedule: 'daily', enabled: true }],
    }),
    // Serveur MCP déclaré d'exemple (EXAMPLE_MCP_DECLARATION) : un outil MCP rend du texte.
    mcp__meteo__get_forecast: ok('Prévisions : 12 °C, averses l’après-midi, vent faible.'),
  };
}
