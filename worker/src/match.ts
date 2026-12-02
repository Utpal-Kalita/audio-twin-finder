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

// ---------- similar matches (no exact two-way match yet) ----------

export interface Taste { artists: string[]; songs: string[] }

/** Normalize a free-text taste item: "JAY-Z, Alicia Keys" style noise removed. */
export function normalizeItem(raw: string): string {
  return normalizeCity(raw); // same rules: accents, case, punctuation
}

/** Same item, allowing for Wrapped's own truncation ("kuch to hua h" vs "kuch to hua hai"). */
function sameItem(x: string, y: string): boolean {
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return s.length >= 5 && l.startsWith(s);
}

function overlap(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  return a.filter((x) => b.some((y) => sameItem(x, y))).length;
}

/** Soft card fit: same field weights as `fits`, but city/sign are scored instead of gated. 0..10 */
export function softFit(card: Person, actual: Person): number {
  const city = card.city === actual.city && card.country === actual.country ? 3 : card.country === actual.country ? 1 : 0;
  const sign = card.sign === actual.sign ? 1 : 0;
  return city + joinScore(card, actual) + ageScore(card.age, actual.age) + sign + listenScore(card.listenTime, actual.listenTime);
}

export const SIMILAR_MIN = 60;

export interface Similarity {
  percent: number;          // 0..100
  cardPercent: number;      // how well the two cards describe each other
  sharedArtists: number;
  sharedSongs: number;
  fields: { city: boolean; age: boolean; sign: boolean; listenTime: boolean; joined: boolean };
}

/**
 * Compatibility score between two entries, 0..100. A ranking score, not a probability.
 * 75% weight: both cards describing each other, using the WEAKER direction
 *   (min, not average, so a lopsided 9/10 vs 5/10 pair can't hide behind 7/10).
 * 25% weight: overlap of the two people's own top artists/songs.
 * Without taste lists on both sides, the card score alone counts.
 */
export function similarity(a: EntryHalves, ta: Taste, b: EntryHalves, tb: Taste): Similarity | null {
  if (a.id === b.id || a.self.country === b.self.country) return null;
  const ab = softFit(a.twin, b.self);
  const ba = softFit(b.twin, a.self);
  const card = Math.min(ab, ba) / 10; // 0..1, weaker direction
  const sa = overlap(ta.artists, tb.artists);
  const ss = overlap(ta.songs, tb.songs);
  const hasTaste = (ta.artists.length || ta.songs.length) && (tb.artists.length || tb.songs.length);
  const maxA = Math.min(ta.artists.length, tb.artists.length);
  const maxS = Math.min(ta.songs.length, tb.songs.length);
  const tasteScore = hasTaste ? (sa + ss) / Math.max(1, maxA + maxS) : 0;
  const percent = Math.round(100 * (hasTaste ? 0.75 * card + 0.25 * tasteScore : card));
  const both = (f: (c: Person, s: Person) => boolean) => f(a.twin, b.self) && f(b.twin, a.self);
  return {
    percent,
    cardPercent: Math.round(card * 100),
    sharedArtists: sa,
    sharedSongs: ss,
    fields: {
      city: both((c, s) => c.city === s.city && c.country === s.country),
      age: both((c, s) => Math.abs(c.age - s.age) <= 1),
      sign: both((c, s) => c.sign === s.sign),
      listenTime: both((c, s) => listenScore(c.listenTime, s.listenTime) >= 0.5),
      joined: both((c, s) => joinScore(c, s) >= 2),
    },
  };
}

// ---------- Taste Explorer: taste-only compatibility ----------

/**
 * How much two people's own top 5 lists overlap, 0..100. Artists weigh 60%, songs 40%;
 * if one kind is missing on either side, the other kind counts fully. A ranking score, not a probability.
 */
export function tasteCompatibility(a: Taste, b: Taste): { percent: number; sharedArtists: number; sharedSongs: number } {
  const sa = overlap(a.artists, b.artists);
  const ss = overlap(a.songs, b.songs);
  const ma = Math.min(a.artists.length, b.artists.length);
  const ms = Math.min(a.songs.length, b.songs.length);
  const ra = ma ? sa / ma : null;
  const rs = ms ? ss / ms : null;
  const score = ra != null && rs != null ? 0.6 * ra + 0.4 * rs : (ra ?? rs ?? 0);
  return { percent: Math.round(score * 100), sharedArtists: sa, sharedSongs: ss };
}
