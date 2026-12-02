// Pure parsers for Wrapped screenshots, OCR'd in the browser (tesseract.js).
// Best effort: every value is shown in the form for the user to check and fix.


const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export interface TwinCardGuess {
  city?: string; countryName?: string; age?: number; sign?: string;
  listenTime?: 'morning' | 'afternoon' | 'evening' | 'late_night'; joinMonth?: number; joinYear?: number;
}

export type ScreenKind = 'twin' | 'songs' | 'artists' | 'unknown';

export function detectKind(text: string): ScreenKind {
  const t = text.toLowerCase();
  if (/audio\s*twin|close to|joined spotify|star sign/.test(t)) return 'twin';
  if (/top\s*songs/.test(t)) return 'songs';
  if (/top\s*artists/.test(t)) return 'artists';
  return 'unknown';
}

export function parseTwinCard(text: string): TwinCardGuess {
  const out: TwinCardGuess = {};
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const lower = text.toLowerCase();

  // "Your audio twin is close to" + "Stockholm," + "Sweden" (may wrap across lines)
  const i = lines.findIndex((l) => /close to/i.test(l));
  if (i >= 0) {
    const after = [lines[i].replace(/.*close to/i, ''), lines[i + 1] ?? '', lines[i + 2] ?? '']
      .join(' ').split(/\b(age|star sign)\b/i)[0];
    const [city, country] = after.split(',').map((s) => s.replace(/[^\p{L}\s.'-]/gu, '').trim());
    if (city) out.city = city;
    if (country) out.countryName = country;
  }

  const sign = SIGNS.find((s) => new RegExp(`\\b${s}\\b`, 'i').test(lower));
  if (sign) out.sign = sign;

  if (/late\s*night|night/.test(lower)) out.listenTime = 'late_night';
  else if (/\bevening\b/.test(lower)) out.listenTime = 'evening';
  else if (/\bafternoon\b/.test(lower)) out.listenTime = 'afternoon';
  else if (/\bmorning\b/.test(lower)) out.listenTime = 'morning';

  // Age: first 2-digit number after the "Age" label.
  const ageMatch = lower.slice(lower.indexOf('age')).match(/\b(1[6-9]|[2-9]\d)\b/);
  if (lower.includes('age') && ageMatch) out.age = Number(ageMatch[1]);

  const joinPart = lower.includes('joined') ? lower.slice(lower.indexOf('joined')) : lower;
  const m = MONTHS.findIndex((mm) => new RegExp(`\\b${mm}\\b`).test(joinPart));
  if (m >= 0) out.joinMonth = m + 1;
  const y = joinPart.match(/\b(20[0-3]\d)\b/);
  if (y) out.joinYear = Number(y[1]);
  return out;
}

/** Strip OCR crumbs: leading stray symbols or one-letter tokens, trailing ellipsis. */
export function clean(s: string): string {
  let t = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(/^([^\p{L}\s]+|\p{L}|\d)\s+/u, '');
  return t.replace(/^[^\p{L}\d]+/u, '').replace(/[\s|]*(\.{2,}|…)?[\s|]*$/u, '').trim();
}

/** "1 Zubeen Garg" ... "5 One Direction". The last occurrence of each number wins (photos above add noise). */
export function parseTopArtists(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([1-5])[\s.)]+(\p{L}.*)$/u);
    if (m && /\p{L}{3,}/u.test(m[2])) out[Number(m[1]) - 1] = clean(m[2]);
  }
  return out.filter(Boolean).slice(0, 5);
}

/**
 * Top songs, from an OCR pass over ONLY the text column right of the album covers.
 * Lines alternate title / artists; artist lines are comma lists ("JAY-Z, Alicia Keys").
 */
export function parseTopSongs(lines: { text: string; confidence: number }[]): { title: string; artists: string }[] {
  const start = lines.findIndex((l) => /top\s*songs/i.test(l.text));
  const out: { title: string; artists: string }[] = [];
  for (const l of lines.slice(start + 1)) {
    if (l.confidence < 40 || /share this story|^\W*next\W*$|top\s*20/i.test(l.text)) continue;
    const t = clean(l.text);
    if (!/\p{L}{3,}/u.test(t)) continue;
    const prev = out[out.length - 1];
    if (prev && !prev.artists && t.includes(',')) prev.artists = t;
    else out.push({ title: t, artists: '' });
  }
  return out.slice(0, 5);
}
