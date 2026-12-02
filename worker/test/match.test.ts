import { describe, expect, it } from 'vitest';
import { bestCandidate, fits, normalizeCity, scorePair, type EntryHalves, type Person } from '../src/match';

const p = (o: Partial<Person> = {}): Person => ({
  city: 'lisbon', country: 'PT', age: 27, sign: 'leo', listenTime: 'evening', joinYear: 2015, joinMonth: 4, ...o,
});
const alice: Person = p();
const bruno: Person = p({ city: 'sao paulo', country: 'BR', age: 25, sign: 'pisces', listenTime: 'late_night', joinYear: 2013, joinMonth: 9 });
const A: EntryHalves = { id: 'a', self: alice, twin: bruno };
const B: EntryHalves = { id: 'b', self: bruno, twin: alice };

describe('normalizeCity', () => {
  it('strips accents, case and punctuation', () => expect(normalizeCity('  São-Paulo ')).toBe('sao paulo'));
});

describe('fits', () => {
  it('perfect card scores 10', () => expect(fits(alice, alice)).toBe(10));
  it('city or sign mismatch is a hard fail', () => {
    expect(fits(alice, p({ city: 'porto' }))).toBeNull();
    expect(fits(alice, p({ sign: 'virgo' }))).toBeNull();
  });
  it('soft fields lose points', () => {
    expect(fits(alice, p({ age: 28 }))).toBe(9);
    expect(fits(alice, p({ listenTime: 'late_night' }))).toBe(9.5);
    expect(fits(alice, p({ joinMonth: null }))).toBe(9);
    expect(fits(alice, p({ joinMonth: 5 }))).toBe(7);
  });
  it('listen time adjacency wraps late night to morning', () =>
    expect(fits(p({ listenTime: 'late_night' }), p({ listenTime: 'morning' }))).toBe(9.5));
});

describe('scorePair', () => {
  it('matches when both cards describe each other', () => expect(scorePair(A, B)?.total).toBe(20));
  it('one-way fit is never a match', () => {
    const C: EntryHalves = { id: 'c', self: bruno, twin: p({ city: 'madrid', country: 'ES' }) };
    expect(scorePair(A, C)).toBeNull();
  });
  it('same country is never a match', () => {
    const X: EntryHalves = { id: 'x', self: p({ country: 'PT', city: 'sao paulo', sign: 'pisces' }), twin: alice };
    expect(scorePair({ ...A, twin: X.self }, X)).toBeNull();
  });
  it('below threshold in one direction fails', () => {
    const B2: EntryHalves = { id: 'b2', self: { ...bruno, age: 30, joinMonth: 1 }, twin: alice };
    expect(scorePair(A, B2)).toBeNull();
  });
});

describe('bestCandidate', () => {
  it('picks the highest scoring entry', () => {
    const B2: EntryHalves = { id: 'b2', self: { ...bruno, age: 26 }, twin: alice };
    expect(bestCandidate(A, [B2, B])?.other.id).toBe('b');
  });

  it('an "other" listening time is neutral and never blocks a match', () => {
    expect(fits(p({ listenTime: 'other' }), p({ listenTime: 'afternoon' }))).toBe(9.5);
    expect(fits(p({ listenTime: 'afternoon' }), p({ listenTime: 'other' }))).toBe(9.5);
  });
});

import { similarity } from '../src/match';
describe('similarity', () => {
  const none = { artists: [], songs: [] };
  it('exact two-way pair with no taste lists is 100%', () => expect(similarity(A, none, B, none)?.percent).toBe(100));
  it('near miss (age off by 2) scores a partial percentage', () => {
    const B3: EntryHalves = { id: 'b3', self: { ...bruno, age: 27 }, twin: alice };
    const s = similarity(A, none, B3, none)!;
    expect(s.percent).toBe(80);
    expect(s.fields.age).toBe(false);
  });
  it('uses the weaker direction, so one-sided fits score low', () => {
    // A's card fits B4 perfectly (10/10) but B4's card fits A poorly (other city in same country, wrong age: 6/10).
    const B4: EntryHalves = { id: 'b4', self: bruno, twin: { ...alice, city: 'porto', age: 40 } };
    expect(similarity(A, none, B4, none)!.percent).toBe(60); // an average would have said 80
  });
  it('shared top artists raise the score', () => {
    const B3: EntryHalves = { id: 'b3', self: { ...bruno, age: 27 }, twin: alice };
    const t1 = { artists: ['zubeen garg', 'pritam', 'one direction'], songs: [] };
    const t2 = { artists: ['pritam', 'zubeen garg', 'adele'], songs: [] };
    expect(similarity(A, t1, B3, t2)!.percent).toBeGreaterThan(similarity(A, none, B3, none)!.percent - 25);
    expect(similarity(A, t1, B3, t2)!.sharedArtists).toBe(2);
  });
  it('same country is never similar', () => expect(similarity(A, none, { ...B, self: { ...bruno, country: 'PT' } }, none)).toBeNull());
});

describe('taste overlap with truncated titles', () => {
  it('counts a Wrapped-truncated title as the same song', () => {
    const none = { artists: [], songs: [] };
    const s = similarity(A, { artists: [], songs: ['kuch to hua h'] }, B, { artists: [], songs: ['kuch to hua hai'] })!;
    expect(s.sharedSongs).toBe(1);
    expect(similarity(A, none, B, none)!.sharedSongs).toBe(0);
  });
});

import { tasteCompatibility } from '../src/match';
describe('tasteCompatibility', () => {
  it('weights artists 60 / songs 40', () => {
    const a = { artists: ['x', 'y'], songs: ['s1', 's2'] };
    expect(tasteCompatibility(a, { artists: ['x', 'y'], songs: ['zz', 'qq'] }).percent).toBe(60);
    expect(tasteCompatibility(a, a).percent).toBe(100);
  });
  it('uses the kind both sides have', () => {
    expect(tasteCompatibility({ artists: ['x', 'y'], songs: [] }, { artists: ['x', 'q'], songs: ['s'] }).percent).toBe(50);
  });
});
