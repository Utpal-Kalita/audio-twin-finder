// Pure matching logic (prd.md §6). No I/O here so it is easy to unit-test.

export const SIGNS = [
  'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo',
  'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces',
] as const;
export type Sign = (typeof SIGNS)[number];

// Order matters: neighbours are "adjacent" (cyclic, late night wraps to morning).
// TODO before launch: confirm the exact labels used on the 2026 twin card (prd.md §13 Q1).
// Only "afternoon" is confirmed from real twin cards. "other" covers any label not in this list and is neutral in scoring.
export const LISTEN_TIMES = ['morning', 'afternoon', 'evening', 'late_night', 'other'] as const;
const CYCLE = ['morning', 'afternoon', 'evening', 'late_night'] as const;
export type ListenTime = (typeof LISTEN_TIMES)[number];

export interface Person {
  city: string;      // normalized city key, see normalizeCity
  country: string;   // ISO alpha-2, upper case
  age: number;
  sign: Sign;
  listenTime: ListenTime;
  joinYear: number;
  joinMonth: number | null;
}

export interface EntryHalves {
  id: string;
  twin: Person; // what MY card says about MY twin
  self: Person; // the same fields about me
}

export const MIN_DIRECTION_SCORE = 8;
export const MAX_DIRECTION_SCORE = 10;

/** Lowercase, strip accents/punctuation, collapse whitespace. "São Paulo " -> "sao paulo" */
export function normalizeCity(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function listenScore(a: ListenTime, b: ListenTime): number {
  if (a === 'other' || b === 'other') return 0.5; // unknown label: never helps or blocks a match
  if (a === b) return 1;
  const i = CYCLE.indexOf(a);
  const j = CYCLE.indexOf(b);
  const d = Math.abs(i - j);
  return d === 1 || d === CYCLE.length - 1 ? 0.5 : 0;
}

function joinScore(card: Person, actual: Person): number {
  if (card.joinYear !== actual.joinYear) return 0;
  if (card.joinMonth != null && actual.joinMonth != null) {
    return card.joinMonth === actual.joinMonth ? 3 : 0;
  }
  return 2; // year-only on at least one side
}

function ageScore(a: number, b: number): number {
  if (a === b) return 2;
  return Math.abs(a - b) === 1 ? 1 : 0;
}

/**
 * How well a twin card describes an actual person, 0..10.
 * Returns null when a hard gate fails (city or sign mismatch).
 */
export function fits(card: Person, actual: Person): number | null {
  if (card.city !== actual.city || card.country !== actual.country) return null;
  if (card.sign !== actual.sign) return null;
  return 3 + joinScore(card, actual) + ageScore(card.age, actual.age) + 1 + listenScore(card.listenTime, actual.listenTime);
}

export interface PairScore {
  scoreAB: number; // A's card vs B's self
  scoreBA: number; // B's card vs A's self
  total: number;
}

/** Two-way agreement: both cards must describe each other. */
export function scorePair(a: EntryHalves, b: EntryHalves): PairScore | null {
  if (a.id === b.id) return null;
  if (a.self.country === b.self.country) return null; // twins live in different countries
  const ab = fits(a.twin, b.self);
  const ba = fits(b.twin, a.self);
  if (ab == null || ba == null) return null;
  if (ab < MIN_DIRECTION_SCORE || ba < MIN_DIRECTION_SCORE) return null;
  return { scoreAB: ab, scoreBA: ba, total: ab + ba };
}

/** Best candidate for `me` among `others`, highest combined score first, ties broken by id for determinism. */
export function bestCandidate(
  me: EntryHalves,
  others: EntryHalves[],
): { other: EntryHalves; score: PairScore } | null {
  let best: { other: EntryHalves; score: PairScore } | null = null;
  for (const other of others) {
    const score = scorePair(me, other);
    if (!score) continue;
    if (!best || score.total > best.score.total || (score.total === best.score.total && other.id < best.other.id)) {
      best = { other, score };
    }
  }
  return best;
}
