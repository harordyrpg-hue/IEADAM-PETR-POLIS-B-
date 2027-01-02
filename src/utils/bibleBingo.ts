export const BINGO_LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export type BingoLetter = (typeof BINGO_LETTERS)[number];

export interface BibleBookSection {
  id: string;
  letter: BingoLetter;
  title: string;
  startIndex: number;
  endIndex: number; // exclusive
  books: readonly string[];
}

export const BIBLE_BOOKS: readonly string[] = [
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
  '2 Crônicas',
  'Esdras',
  'Neemias',
  'Ester',
  'Jó',
  'Salmos',
  'Provérbios',
  'Eclesiastes',
  'Cânticos',
  'Isaías',
  'Jeremias',
  'Lamentações',
  'Ezequiel',
  'Daniel',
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
  'Mateus',
  'Marcos',
  'Lucas',
  'João',
  'Atos',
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
  'Hebreus',
  'Tiago',
  '1 Pedro',
  '2 Pedro',
  '1 João',
  '2 João',
  '3 João',
  'Judas',
  'Apocalipse',
] as const;

// Exact 5-column split from the attached reference files:
// B: 0..13 (13), I: 13..26 (13), N: 26..39 (13), G: 39..53 (14), O: 53..66 (13)
export const BIBLE_BOOK_SECTIONS: readonly BibleBookSection[] = [
  {
    id: 'b-lei-inicio',
    letter: 'B',
    title: 'Lei e início',
    startIndex: 0,
    endIndex: 13,
    books: BIBLE_BOOKS.slice(0, 13),
  },
  {
    id: 'i-historias-poesia',
    letter: 'I',
    title: 'Histórias e poesia',
    startIndex: 13,
    endIndex: 26,
    books: BIBLE_BOOKS.slice(13, 26),
  },
  {
    id: 'n-profetas',
    letter: 'N',
    title: 'Profetas',
    startIndex: 26,
    endIndex: 39,
    books: BIBLE_BOOKS.slice(26, 39),
  },
  {
    id: 'g-evangelhos-efesios',
    letter: 'G',
    title: 'Evangelhos a Efésios',
    startIndex: 39,
    endIndex: 53,
    books: BIBLE_BOOKS.slice(39, 53),
  },
  {
    id: 'o-cartas-apocalipse',
    letter: 'O',
    title: 'Cartas e Apocalipse',
    startIndex: 53,
    endIndex: 66,
    books: BIBLE_BOOKS.slice(53, 66),
  },
] as const;

export const BINGO_FREE_INDEX = 12;
export const BINGO_FREE_LABEL = 'Livre';

const LETTER_SPOKEN_PT: Record<BingoLetter, string> = {
  B: 'bê',
  I: 'i',
  N: 'êne',
  G: 'gê',
  O: 'ó',
};

export const BINGO_DRAW_STORAGE_KEY = 'ptb_bingo_draw_state_v1';
export const BINGO_PLAYER_STORAGE_KEY = 'ptb_bingo_player_state_v1';
export const BINGO_VOICE_STORAGE_KEY = 'ptb_bingo_voice_enabled_v1';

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

export function getLetterForBookIndex(bookIndex: number): BingoLetter {
  const section = BIBLE_BOOK_SECTIONS.find(
    (s) => bookIndex >= s.startIndex && bookIndex < s.endIndex
  );
  return section ? section.letter : 'O';
}

export function getLetterForBook(book: string): BingoLetter {
  const idx = BIBLE_BOOKS.indexOf(book);
  return idx >= 0 ? getLetterForBookIndex(idx) : 'B';
}

export function getSectionForBook(book: string): BibleBookSection {
  const idx = BIBLE_BOOKS.indexOf(book);
  const found = BIBLE_BOOK_SECTIONS.find((s) => idx >= s.startIndex && idx < s.endIndex);
  return found ?? BIBLE_BOOK_SECTIONS[0];
}

export function formatCallLabel(book: string): string {
  return `${getLetterForBook(book)}, ${book}`;
}

export function formatSpokenCall(book: string): string {
  const letter = getLetterForBook(book);
  const spokenBook = book
    .replace(/^1 /, 'Primeiro ')
    .replace(/^2 /, 'Segundo ')
    .replace(/^3 /, 'Terceiro ');
  return `Letra ${LETTER_SPOKEN_PT[letter]}. ${spokenBook}`;
}

export function normalizeCardCode(raw: string): string {
  return raw
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

/**
 * Exact deterministic card generator matching the reference HTML files:
 * Each B-I-N-G-O column draws 5 unique books from its exact range in G,
 * sorted in canonical Bible order, with index 12 (center) fixed as "Livre".
 */
export function generateCardIndicesByCode(rawCode: string): number[] {
  const code = normalizeCardCode(rawCode) || 'PTB01';
  let s = 0;
  for (const ch of code) {
    s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  }
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const cols = BIBLE_BOOK_SECTIONS.map((sec) => {
    const pool: number[] = [];
    for (let i = sec.startIndex; i < sec.endIndex; i++) {
      pool.push(i);
    }
    const picked: number[] = [];
    while (picked.length < 5) {
      picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
    }
    return picked.sort((a, b) => a - b);
  });

  const grid: number[] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 5; x++) {
      grid.push(x === 2 && y === 2 ? -1 : cols[x][y]);
    }
  }
  return grid;
}

export function generateCardByCode(rawCode: string): string[] {
  return generateCardIndicesByCode(rawCode).map((idx) =>
    idx < 0 ? BINGO_FREE_LABEL : BIBLE_BOOKS[idx]
  );
}

export function generateRandomCardCode(): string {
  return Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, 'X');
}

export function generateUniqueCardCodes(count: number, exclude: Iterable<string> = []): string[] {
  const safeCount = Math.max(1, Math.min(200, Math.floor(count)));
  const seen = new Set<string>();
  for (const item of exclude) {
    const norm = normalizeCardCode(item);
    if (norm) seen.add(norm);
  }
  const codes: string[] = [];
  let attempts = 0;
  while (codes.length < safeCount && attempts < safeCount * 15 + 100) {
    attempts++;
    const candidate = generateRandomCardCode();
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

export function loadVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(BINGO_VOICE_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveVoiceEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BINGO_VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors safely
  }
}

export function loadPlayerState(): BingoPlayerState {
  const fallbackCode = generateRandomCardCode();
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
    const code =
      normalizeCardCode(typeof parsed.code === 'string' ? parsed.code : '') || fallbackCode;
    const markedSet = new Set<number>();
    if (Array.isArray(parsed.markedIndices)) {
      for (const idx of parsed.markedIndices) {
        if (
          typeof idx === 'number' &&
          Number.isInteger(idx) &&
          idx >= 0 &&
          idx < 25 &&
          idx !== BINGO_FREE_INDEX
        ) {
          markedSet.add(idx);
        }
      }
    }
    const printCountRaw = typeof parsed.printCount === 'number' ? Math.floor(parsed.printCount) : 20;
    const printCount = Math.max(1, Math.min(200, Number.isFinite(printCountRaw) ? printCountRaw : 20));
    const printCodes = Array.isArray(parsed.printCodes)
      ? parsed.printCodes
          .filter((c): c is string => typeof c === 'string')
          .map(normalizeCardCode)
          .filter(Boolean)
          .slice(0, 200)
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

export function savePlayerState(
  state: Omit<BingoPlayerState, 'updatedAt'> & { updatedAt?: string }
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: BingoPlayerState = {
      code: normalizeCardCode(state.code) || generateRandomCardCode(),
      markedIndices: state.markedIndices.filter((i) => i >= 0 && i < 25 && i !== BINGO_FREE_INDEX),
      printCount: Math.max(1, Math.min(200, Math.floor(state.printCount || 20))),
      printCodes: state.printCodes.slice(0, 200),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(BINGO_PLAYER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors safely
  }
}
