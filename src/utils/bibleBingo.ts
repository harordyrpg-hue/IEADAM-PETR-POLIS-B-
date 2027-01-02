export interface BibleBookSection {
  id: string;
  title: string;
  books: readonly string[];
}

export const BIBLE_BOOK_SECTIONS: readonly BibleBookSection[] = [
  {
    id: 'lei-inicio',
    title: 'Lei e início',
    books: [
      'Gênesis',
      'Êxodo',
      'Levítico',
      'Números',
      'Deuteronômio',
      'Josué',
      'Juízes',
      'Rute',
      '1 Samuel',
      '2 Samuel',
      '1 Reis',
      '2 Reis',
      '1 Crônicas',
    ],
  },
  {
    id: 'historias-poesia',
    title: 'Histórias e poesia',
    books: [
      '2 Crônicas',
      'Esdras',
      'Neemias',
      'Ester',
      'Jó',
      'Salmos',
      'Provérbios',
      'Eclesiastes',
      'Cânticos',
    ],
  },
  {
    id: 'profetas-maiores',
    title: 'Profetas maiores',
    books: ['Isaías', 'Jeremias', 'Lamentações', 'Ezequiel', 'Daniel'],
  },
  {
    id: 'profetas-menores',
    title: 'Profetas menores',
    books: [
      'Oseias',
      'Joel',
      'Amós',
      'Obadias',
      'Jonas',
      'Miqueias',
      'Naum',
      'Habacuque',
      'Sofonias',
      'Ageu',
      'Zacarias',
      'Malaquias',
    ],
  },
  {
    id: 'evangelhos-atos',
    title: 'Evangelhos e Atos',
    books: ['Mateus', 'Marcos', 'Lucas', 'João', 'Atos'],
  },
  {
    id: 'cartas-paulo',
    title: 'Cartas de Paulo',
    books: [
      'Romanos',
      '1 Coríntios',
      '2 Coríntios',
      'Gálatas',
      'Efésios',
      'Filipenses',
      'Colossenses',
      '1 Tessalonicenses',
      '2 Tessalonicenses',
      '1 Timóteo',
      '2 Timóteo',
      'Tito',
      'Filemom',
    ],
  },
  {
    id: 'cartas-gerais-fim',
    title: 'Cartas gerais e fim',
    books: [
      'Hebreus',
      'Tiago',
      '1 Pedro',
      '2 Pedro',
      '1 João',
      '2 João',
      '3 João',
      'Judas',
      'Apocalipse',
    ],
  },
] as const;

export const BIBLE_BOOKS: readonly string[] = BIBLE_BOOK_SECTIONS.flatMap((s) => s.books);

export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export const BINGO_FREE_INDEX = 12;
export const BINGO_FREE_LABEL = 'Livre';

const CARD_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const BINGO_DRAW_STORAGE_KEY = 'ptb_bingo_draw_state_v1';
export const BINGO_PLAYER_STORAGE_KEY = 'ptb_bingo_player_state_v1';

export interface BingoDrawState {
  drawnOrder: string[];
  updatedAt: string;
}

export interface BingoPlayerState {
  code: string;
  markedIndices: number[];
  printCount: number;
  printCodes: string[];
  updatedAt: string;
}

export interface BingoWinResult {
  isBingo: boolean;
  isFullCard: boolean;
  winningLines: number[][];
  winningCellIndices: number[];
  matchedBooksCount: number;
  totalBooks: number;
}

const WINNING_LINES: readonly (readonly number[])[] = [
  // Rows
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  // Columns
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  // Diagonals
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

export function normalizeCardCode(raw: string): string {
  return raw
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

/**
 * FNV-1a 32-bit hash for deterministic seeding from a card code.
 */
function hashCardCode(code: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically generates a 5x5 (25-cell) Bingo Bíblico card from a code.
 * The center cell (index 12) is always "Livre".
 */
export function generateCardByCode(rawCode: string): string[] {
  const code = normalizeCardCode(rawCode);
  const effectiveCode = code || 'PTB01';
  const rng = createSeededRng(hashCardCode(`PTB_BINGO_V1:${effectiveCode}`));

  const pool = [...BIBLE_BOOKS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const cells: string[] = [];
  let bookCursor = 0;
  for (let i = 0; i < 25; i++) {
    if (i === BINGO_FREE_INDEX) {
      cells.push(BINGO_FREE_LABEL);
    } else {
      cells.push(pool[bookCursor++]);
    }
  }
  return cells;
}

export function generateRandomCardCode(length = 5): string {
  const len = Math.max(4, Math.min(8, length));
  let result = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(len);
    crypto.getRandomValues(values);
    for (let i = 0; i < len; i++) {
      result += CARD_CODE_ALPHABET[values[i] % CARD_CODE_ALPHABET.length];
    }
    return result;
  }
  for (let i = 0; i < len; i++) {
    result += CARD_CODE_ALPHABET[Math.floor(Math.random() * CARD_CODE_ALPHABET.length)];
  }
  return result;
}

export function generateUniqueCardCodes(count: number, exclude: Iterable<string> = []): string[] {
  const safeCount = Math.max(1, Math.min(100, Math.floor(count)));
  const seen = new Set<string>();
  for (const item of exclude) {
    const norm = normalizeCardCode(item);
    if (norm) seen.add(norm);
  }
  const codes: string[] = [];
  let attempts = 0;
  while (codes.length < safeCount && attempts < safeCount * 10 + 50) {
    attempts++;
    const candidate = generateRandomCardCode(5);
    if (!seen.has(candidate)) {
      seen.add(candidate);
      codes.push(candidate);
    }
  }
  return codes;
}

export function evaluateBingoIndices(markedIndices: Iterable<number>): BingoWinResult {
  const markedSet = new Set<number>([BINGO_FREE_INDEX]);
  let matchedBooksCount = 0;
  for (const idx of markedIndices) {
    if (idx >= 0 && idx < 25 && idx !== BINGO_FREE_INDEX && !markedSet.has(idx)) {
      markedSet.add(idx);
      matchedBooksCount++;
    }
  }

  const winningLines: number[][] = [];
  const winningCellSet = new Set<number>();

  for (const line of WINNING_LINES) {
    if (line.every((idx) => markedSet.has(idx))) {
      winningLines.push([...line]);
      for (const idx of line) {
        winningCellSet.add(idx);
      }
    }
  }

  return {
    isBingo: winningLines.length > 0,
    isFullCard: matchedBooksCount >= 24,
    winningLines,
    winningCellIndices: Array.from(winningCellSet),
    matchedBooksCount,
    totalBooks: 24,
  };
}

export function checkCardAgainstDrawn(
  rawCode: string,
  drawnBooks: Iterable<string>
): {
  code: string;
  cells: string[];
  matchedIndices: number[];
  result: BingoWinResult;
} {
  const code = normalizeCardCode(rawCode);
  const cells = generateCardByCode(code);
  const drawnSet = new Set<string>(drawnBooks);
  const matchedIndices: number[] = [];

  for (let i = 0; i < cells.length; i++) {
    if (i === BINGO_FREE_INDEX) {
      matchedIndices.push(i);
    } else if (drawnSet.has(cells[i])) {
      matchedIndices.push(i);
    }
  }

  return {
    code,
    cells,
    matchedIndices,
    result: evaluateBingoIndices(matchedIndices),
  };
}

const validBookSet = new Set<string>(BIBLE_BOOKS);

export function loadDrawState(): BingoDrawState {
  const fallback: BingoDrawState = {
    drawnOrder: [],
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(BINGO_DRAW_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<BingoDrawState>;
    const seen = new Set<string>();
    const drawnOrder: string[] = [];
    if (Array.isArray(parsed.drawnOrder)) {
      for (const item of parsed.drawnOrder) {
        if (typeof item === 'string' && validBookSet.has(item) && !seen.has(item)) {
          seen.add(item);
          drawnOrder.push(item);
        }
      }
    }
    return {
      drawnOrder,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function saveDrawState(drawnOrder: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: BingoDrawState = {
      drawnOrder,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(BINGO_DRAW_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/private mode errors safely
  }
}

export function loadPlayerState(): BingoPlayerState {
  const fallbackCode = generateRandomCardCode(5);
  const fallback: BingoPlayerState = {
    code: fallbackCode,
    markedIndices: [],
    printCount: 20,
    printCodes: [],
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(BINGO_PLAYER_STORAGE_KEY);
    if (!raw) {
      savePlayerState(fallback);
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<BingoPlayerState>;
    const code = normalizeCardCode(typeof parsed.code === 'string' ? parsed.code : '') || fallbackCode;
    const markedSet = new Set<number>();
    if (Array.isArray(parsed.markedIndices)) {
      for (const idx of parsed.markedIndices) {
        if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < 25 && idx !== BINGO_FREE_INDEX) {
          markedSet.add(idx);
        }
      }
    }
    const printCountRaw = typeof parsed.printCount === 'number' ? Math.floor(parsed.printCount) : 20;
    const printCount = Math.max(1, Math.min(100, Number.isFinite(printCountRaw) ? printCountRaw : 20));
    const printCodes = Array.isArray(parsed.printCodes)
      ? parsed.printCodes
          .filter((c): c is string => typeof c === 'string')
          .map(normalizeCardCode)
          .filter(Boolean)
          .slice(0, 100)
      : [];
    return {
      code,
      markedIndices: Array.from(markedSet),
      printCount,
      printCodes,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : fallback.updatedAt,
    };
  } catch {
    return fallback;
  }
}

export function savePlayerState(state: Omit<BingoPlayerState, 'updatedAt'> & { updatedAt?: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: BingoPlayerState = {
      code: normalizeCardCode(state.code) || generateRandomCardCode(5),
      markedIndices: state.markedIndices.filter((i) => i >= 0 && i < 25 && i !== BINGO_FREE_INDEX),
      printCount: Math.max(1, Math.min(100, Math.floor(state.printCount || 20))),
      printCodes: state.printCodes.slice(0, 100),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(BINGO_PLAYER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors safely
  }
}
