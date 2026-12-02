import { sendGmail } from './smtp';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { decrypt, encrypt, newId, randomToken, sha256 } from './crypto';
import { LISTEN_TIMES, SIGNS, SIMILAR_MIN, tasteCompatibility, bestCandidate, normalizeCity, normalizeItem, similarity, type EntryHalves, type Person, type Taste } from './match';

export interface Env {
  DB: D1Database;
  WEB_ORIGIN: string;          // e.g. https://audiotwinfinder.vercel.app
  SUNSET_DATE: string;         // ISO date; all data is deleted after this
  ENC_KEY: string;             // secret: 32 bytes base64 (AES-GCM)
  PEPPER: string;              // secret: random string for email hashing
  TURNSTILE_SECRET?: string;   // secret: optional, enables bot check
  GMAIL_USER?: string;         // Gmail SMTP sender, the only mail path
  GMAIL_APP_PASSWORD?: string; // secret: Google app password for GMAIL_USER
  MAIL_DAILY_CAP?: string;     // max mails per UTC day (default 100)
  MAIL_SIMILAR_DAILY_CAP?: string; // of that, max close-match mails per UTC day (default 30), so sign-in links are never starved
  RATE_LIMITER?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

type C = Context<{ Bindings: Env; Variables: { entry: EntryRow } }>;

// ---------- validation ----------

const personSchema = z.object({
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  age: z.number().int().min(18).max(100),
  sign: z.enum(SIGNS),
  listenTime: z.enum(LISTEN_TIMES),
  // Checked against the clock at request time (Workers report 1970 at startup).
  joinYear: z.number().int().min(2006).refine((y) => y <= new Date().getUTCFullYear(), 'Join year is in the future.'),
  joinMonth: z.number().int().min(1).max(12).nullable(),
});
const twinSchema = personSchema.extend({
  // Optional: not every 2026 twin card shows a gift song.
  giftSong: z.string().trim().max(120).default(''),
  giftArtist: z.string().trim().max(120).default(''),
});
// The poster's OWN Wrapped top 5 (artists and songs). Optional; improves similar matches.
const tasteList = z.array(z.string().trim().min(1).max(120)).max(5).default([]);
const tasteSchema = z.object({ artists: tasteList, songs: tasteList }).default({ artists: [], songs: [] });
const createSchema = z.object({
  twin: twinSchema,
  self: personSchema,
  taste: tasteSchema,
  explore: z.boolean().default(false),
  email: z.string().trim().email().max(200).optional().or(z.literal('').transform(() => undefined)),
  consents: z.object({ age18: z.literal(true), purpose: z.literal(true), reveal: z.literal(true) }),
  turnstileToken: z.string().optional(),
});
const editSchema = z.object({ twin: twinSchema, self: personSchema, taste: tasteSchema });

// Rejects things that look like phone numbers or street addresses (prd.md §9.5).
const handleSchema = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .refine((h) => !/(\+?\d[\d\s().-]{7,}\d)/.test(h), 'Please share a username, not a phone number.')
  .refine((h) => !/\d+\s+\p{L}+\s+(street|st|road|rd|avenue|ave|lane|ln|blvd|drive|dr)\b/iu.test(h), 'Please don’t share an address.')
  .refine((h) => !/[<>]/.test(h), 'Invalid characters.');

// ---------- db helpers ----------

interface EntryRow {
  id: string; status: string; email_enc: string | null;
  t_city: string; t_country: string; t_age: number; t_sign: string; t_listen_time: string;
  t_join_year: number; t_join_month: number | null; t_gift_song: string; t_gift_artist: string;
  s_city: string; s_country: string; s_age: number; s_sign: string; s_listen_time: string;
  s_join_year: number; s_join_month: number | null;
  edits_day: string | null; edits_count: number; expires_at: string; top_artists: string; top_songs: string; explore_opt_in: number; similar_notified: string; similar_notified_at: string | null;
}
interface MatchRow {
  id: string; entry_a: string; entry_b: string; score_ab: number; score_ba: number; state: string;
  a_gift_ok: number | null; b_gift_ok: number | null; a_handle_enc: string | null; b_handle_enc: string | null;
  kind: string; similarity: number | null; requested_by: string | null;
}

const DECLINED = 'DECLINED';
const now = () => new Date().toISOString();

function rowToHalves(r: EntryRow): EntryHalves {
  return {
    id: r.id,
    twin: { city: r.t_city, country: r.t_country, age: r.t_age, sign: r.t_sign as Person['sign'], listenTime: r.t_listen_time as Person['listenTime'], joinYear: r.t_join_year, joinMonth: r.t_join_month },
    self: { city: r.s_city, country: r.s_country, age: r.s_age, sign: r.s_sign as Person['sign'], listenTime: r.s_listen_time as Person['listenTime'], joinYear: r.s_join_year, joinMonth: r.s_join_month },
  };
}

function personColumns(prefix: 't' | 's', p: z.infer<typeof personSchema>) {
  return {
    [`${prefix}_city`]: normalizeCity(p.city),
    [`${prefix}_country`]: p.country,
    [`${prefix}_age`]: p.age,
    [`${prefix}_sign`]: p.sign,
    [`${prefix}_listen_time`]: p.listenTime,
    [`${prefix}_join_year`]: p.joinYear,
    [`${prefix}_join_month`]: p.joinMonth,
  };
}

function tasteColumns(t: { artists: string[]; songs: string[] }) {
  const norm = (xs: string[]) => JSON.stringify([...new Set(xs.map(normalizeItem).filter(Boolean))]);
  return { top_artists: norm(t.artists), top_songs: norm(t.songs) };
}
function rowTaste(r: EntryRow): Taste {
  try { return { artists: JSON.parse(r.top_artists), songs: JSON.parse(r.top_songs) }; } catch { return { artists: [], songs: [] }; }
}

const pairHash = (a: string, b: string) => sha256([a, b].sort().join(':'));

async function bumpStat(db: D1Database, key: string) {
  await db.prepare('UPDATE stats SET value = value + 1 WHERE key = ?').bind(key).run();
}

/** Find and store the best candidate for an active entry (prd.md §6.5). */
export async function runMatching(db: D1Database, entryId: string): Promise<string | null> {
  const me = await db.prepare("SELECT * FROM entries WHERE id = ? AND status = 'active'").bind(entryId).first<EntryRow>();
  if (!me) return null;
  // Hard gates via index: their self = my card, my self = their card.
  const { results } = await db
    .prepare(
      `SELECT * FROM entries WHERE status = 'active' AND id != ?
         AND s_city = ? AND s_country = ? AND s_sign = ?
         AND t_city = ? AND t_country = ? AND t_sign = ? LIMIT 50`,
    )
    .bind(me.id, me.t_city, me.t_country, me.t_sign, me.s_city, me.s_country, me.s_sign)
    .all<EntryRow>();
  const closed = new Set<string>();
  for (const r of results) {
    const h = await pairHash(me.id, r.id);
    if (await db.prepare('SELECT 1 FROM closed_pairs WHERE pair_hash = ?').bind(h).first()) closed.add(r.id);
  }
  const best = bestCandidate(rowToHalves(me), results.filter((r) => !closed.has(r.id)).map(rowToHalves));
  if (!best) return null;
  const id = await pairHash(me.id, best.other.id);
  const t = now();
  // Both entries move to 'matched' atomically, only if both are still active.
  const res = await db.batch([
    db.prepare(
      `INSERT INTO matches (id, entry_a, entry_b, score_ab, score_ba, state, created_at, updated_at)
       SELECT ?, ?, ?, ?, ?, 'candidate', ?, ?
       WHERE (SELECT COUNT(*) FROM entries WHERE id IN (?, ?) AND status = 'active') = 2
       ON CONFLICT(id) DO NOTHING`,
    ).bind(id, me.id, best.other.id, best.score.scoreAB, best.score.scoreBA, t, t, me.id, best.other.id),
    db.prepare(
      `UPDATE entries SET status = 'matched', updated_at = ? WHERE id IN (?, ?) AND status = 'active'
         AND EXISTS (SELECT 1 FROM matches WHERE id = ? AND state = 'candidate')`,
    ).bind(t, me.id, best.other.id, id),
  ]);
  return res[0].meta.changes ? id : null;
}

async function activeMatchFor(db: D1Database, entryId: string) {
  return db
    .prepare("SELECT * FROM matches WHERE (entry_a = ? OR entry_b = ?) AND state IN ('candidate','confirmed') LIMIT 1")
    .bind(entryId, entryId)
    .first<MatchRow>();
}

/** Close a match: remember the pair so it is never suggested again, free both entries, try again. */
async function closeMatch(env: Env, m: MatchRow) {
  const db = env.DB;
  const t = now();
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO closed_pairs (pair_hash, created_at) VALUES (?, ?)').bind(m.id, t),
    db.prepare('DELETE FROM matches WHERE id = ?').bind(m.id),
    db.prepare("UPDATE entries SET status = 'active', updated_at = ? WHERE id IN (?, ?) AND status = 'matched'").bind(t, m.entry_a, m.entry_b),
  ]);
  await matchAndNotify(env, m.entry_a);
  await matchAndNotify(env, m.entry_b);
}

async function verifyTurnstile(env: Env, token: string | undefined, ip: string | undefined) {
  if (!env.TURNSTILE_SECRET) return true; // disabled in local dev
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const j = (await r.json()) as { success: boolean };
  return j.success;
}

function emailConfigured(env: Env): boolean {
  return !!(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);
}

/** Counts this send against a per-day cap (stats table, key <keyPrefix>YYYYMMDD). Returns false when the cap is reached. */
async function takeMailSlot(env: Env, keyPrefix = 'mail_', cap = Number(env.MAIL_DAILY_CAP ?? '100') || 100): Promise<boolean> {
  const key = keyPrefix + new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const r = await env.DB.prepare(
    'INSERT INTO stats (key, value) VALUES (?, 1) ON CONFLICT(key) DO UPDATE SET value = value + 1 WHERE value < ? RETURNING value',
  ).bind(key, cap).first<{ value: number }>();
  return !!r;
}

/** Sends through Gmail SMTP. Every mail type shares one daily cap. Returns true only if the mail was sent. */
async function sendEmail(env: Env, to: string, subject: string, text: string): Promise<boolean> {
  if (!emailConfigured(env)) {
    console.log(`[email disabled] to=<redacted> subject=${subject}\n${text}`);
    return false;
  }
  if (!(await takeMailSlot(env))) {
    console.error('email skipped: daily cap reached');
    return false;
  }
  try {
    await sendGmail({ user: env.GMAIL_USER!, pass: env.GMAIL_APP_PASSWORD!, fromName: 'Audio Twin Finder' }, to, subject, text);
    return true;
  } catch (e) {
    console.error('email failed', (e as Error).message);
    return false;
  }
}

async function notify(env: Env, entryId: string, subject: string, text: string): Promise<boolean> {
  const r = await env.DB.prepare('SELECT email_enc FROM entries WHERE id = ?').bind(entryId).first<{ email_enc: string | null }>();
  if (!r?.email_enc) return false;
  return sendEmail(env, await decrypt(r.email_enc, env.ENC_KEY), subject, `${text}\n\nIf this landed in your spam folder, please mark it as "Not spam".`);
}

async function issueMagicLink(env: Env, entryId: string, email: string, purpose: 'verify' | 'login') {
  const token = randomToken();
  const exp = new Date(Date.now() + 60 * 60_000).toISOString();
  await env.DB.prepare('INSERT INTO magic_tokens (token_hash, entry_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), entryId, exp).run();
  const link = `${env.WEB_ORIGIN}/me/#magic=${token}`;
  const subject = purpose === 'verify' ? 'Activate your Audio Twin card' : 'Your Audio Twin Finder link';
  await sendEmail(env, email, subject, `Open this link to ${purpose === 'verify' ? 'activate your card' : 'manage your card'} (valid 60 minutes):\n\n${link}\n\nIf this landed in your spam folder, please mark it as "Not spam" so the next alert reaches your inbox.\n\nIf you didn't ask for this, ignore this email.`);
}

// ---------- app ----------

const app = new Hono<{ Bindings: Env; Variables: { entry: EntryRow } }>();

app.use('/api/*', async (c, next) => cors({ origin: c.env.WEB_ORIGIN, allowHeaders: ['Content-Type', 'Authorization'], allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'] })(c, next));

// Rate-limit the two unauthenticated write endpoints (per hashed IP).
const limited = async (c: C, next: () => Promise<void>) => {
  if (c.env.RATE_LIMITER) {
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
    const { success } = await c.env.RATE_LIMITER.limit({ key: await sha256(ip + c.env.PEPPER) });
    if (!success) return c.json({ error: 'Too many requests. Please try again in a minute.' }, 429);
  }
  await next();
};
app.use('/api/entries', limited);
app.use('/api/auth/*', limited);

async function auth(c: C, next: () => Promise<void>) {
  const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return c.json({ error: 'Not signed in' }, 401);
  const entry = await c.env.DB.prepare('SELECT * FROM entries WHERE access_hash = ?').bind(await sha256(token)).first<EntryRow>();
  if (!entry) return c.json({ error: 'This link is no longer valid. Your card may have been deleted.' }, 401);
  c.set('entry', entry);
  await next();
}

app.get('/api/health', (c) => c.json({ ok: true }));

app.get('/api/stats', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT key, value FROM stats').all<{ key: string; value: number }>();
  const s = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const w = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM entries WHERE status = 'active'").first<{ n: number }>();
  return c.json({ posts: s.posts ?? 0, matches: s.matches ?? 0, waiting: w?.n ?? 0, sunsetDate: c.env.SUNSET_DATE }, 200, { 'Cache-Control': 'public, max-age=60' });
});

app.post('/api/entries', async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Some details look wrong.', issues: parsed.error.issues }, 400);
  const d = parsed.data;
  // No email sender configured: never collect an address that could not be used (the card would stay pending forever).
  if (!emailConfigured(c.env)) d.email = undefined;
  if (!(await verifyTurnstile(c.env, d.turnstileToken, c.req.header('cf-connecting-ip')))) return c.json({ error: 'Bot check failed. Please try again.' }, 400);
  if (d.twin.country === d.self.country) return c.json({ error: 'Audio Twins live in different countries. Please check the countries.' }, 400);

  let emailHash: string | null = null;
  let emailEnc: string | null = null;
  if (d.email) {
    emailHash = await sha256(d.email.toLowerCase() + c.env.PEPPER);
    if (await c.env.DB.prepare('SELECT 1 FROM entries WHERE email_hash = ?').bind(emailHash).first())
      return c.json({ error: 'There is already a card for this email. Use "Manage my card" to get a link.' }, 409);
    emailEnc = await encrypt(d.email, c.env.ENC_KEY);
  }

  const id = newId();
  const access = randomToken();
  const t = now();
  const cols: Record<string, unknown> = {
    id, access_hash: await sha256(access), email_hash: emailHash, email_enc: emailEnc,
    status: d.email ? 'pending_verify' : 'active',
    ...personColumns('t', d.twin), t_gift_song: d.twin.giftSong, t_gift_artist: d.twin.giftArtist,
    ...personColumns('s', d.self), ...tasteColumns(d.taste), explore_opt_in: d.explore ? 1 : 0,
    created_at: t, updated_at: t, expires_at: c.env.SUNSET_DATE,
  };
  const keys = Object.keys(cols);
  await c.env.DB.prepare(`INSERT INTO entries (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => cols[k])).run();
  await bumpStat(c.env.DB, 'posts');

  if (d.email) await issueMagicLink(c.env, id, d.email, 'verify');
  else await matchAndNotify(c.env, id, { similar: true });
  return c.json({ token: access, status: cols.status }, 201);
});

// Exchange a magic-link token for a fresh access token (verifies the email on first use).
app.post('/api/auth/magic', async (c) => {
  const { token } = (await c.req.json().catch(() => ({}))) as { token?: string };
  if (!token) return c.json({ error: 'Missing token' }, 400);
  const h = await sha256(token);
  const row = await c.env.DB.prepare('SELECT * FROM magic_tokens WHERE token_hash = ?').bind(h).first<{ entry_id: string; expires_at: string; used_at: string | null }>();
  if (!row || row.used_at || row.expires_at < now()) return c.json({ error: 'This link has expired. Request a new one.' }, 400);
  const access = randomToken();
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE magic_tokens SET used_at = ? WHERE token_hash = ?').bind(t, h),
    c.env.DB.prepare("UPDATE entries SET access_hash = ?, status = CASE WHEN status = 'pending_verify' THEN 'active' ELSE status END, updated_at = ? WHERE id = ?").bind(await sha256(access), t, row.entry_id),
  ]);
  await matchAndNotify(c.env, row.entry_id, { similar: true });
  return c.json({ token: access });
});

// Request a sign-in link for an existing card. Always answers the same way (no account enumeration).
app.post('/api/auth/link', async (c) => {
  const { email } = (await c.req.json().catch(() => ({}))) as { email?: string };
  const ok = z.string().email().safeParse(email);
  if (ok.success) {
    const e = await c.env.DB.prepare('SELECT id FROM entries WHERE email_hash = ?').bind(await sha256(ok.data.toLowerCase() + c.env.PEPPER)).first<{ id: string }>();
    if (e) await issueMagicLink(c.env, e.id, ok.data, 'login');
  }
  return c.json({ message: 'If there is a card for that email, a link is on its way.' });
});

async function matchAndNotify(env: Env, entryId: string, opts: { similar?: boolean } = {}) {
  const id = await runMatching(env.DB, entryId);
  if (id) await notifyCandidate(env, id);
  else if (opts.similar) await notifyNewSimilar(env, entryId);
}

/**
 * A card just went live (or changed). Everyone it is a close match for hears about it by email:
 * once per pair, and at most one such email per person per day. The new poster sees the list on screen.
 */
async function notifyNewSimilar(env: Env, entryId: string) {
  const me = await env.DB.prepare("SELECT * FROM entries WHERE id = ? AND status = 'active'").bind(entryId).first<EntryRow>();
  if (!me) return;
  const dayAgo = new Date(Date.now() - 20 * 3_600_000).toISOString();
  const similarCap = Number(env.MAIL_SIMILAR_DAILY_CAP ?? '30') || 30;
  for (const { other, sim } of (await similarFor(env, me)).items) {
    if (!other.email_enc || (other.similar_notified_at && other.similar_notified_at > dayAgo)) continue;
    const pair = await pairHash(me.id, other.id);
    let seen: string[] = [];
    try { seen = JSON.parse(other.similar_notified); } catch { /* reset */ }
    if (seen.includes(pair)) continue;
    // Close-match mail gets at most MAIL_SIMILAR_DAILY_CAP of the shared daily cap, so sign-in links are never starved.
    // A skipped pair is not marked sent, so it can still go out on a later day.
    if (!(await takeMailSlot(env, 'mail_similar_', similarCap))) {
      console.error('close-match email skipped: daily close-match cap reached');
      continue;
    }
    const taste = sim.sharedArtists + sim.sharedSongs;
    const sent = await notify(env, other.id, 'New close match for your Audio Twin card',
      `Someone ${sim.percent}% compatible just posted their card${taste ? `, and you share ${taste} of your top artists and songs` : ''}. ` +
      `See what lined up and choose whether to connect (nothing is shared unless you both say yes): ${env.WEB_ORIGIN}/me/`);
    // Only remember it once it actually went out (not blocked by the daily cap or a send error).
    if (sent) {
      await env.DB.prepare('UPDATE entries SET similar_notified = ?, similar_notified_at = ? WHERE id = ?')
        .bind(JSON.stringify([...seen, pair].slice(-50)), now(), other.id).run();
    }
  }
}

async function notifyCandidate(env: Env, matchId: string) {
  const m = await env.DB.prepare('SELECT entry_a, entry_b FROM matches WHERE id = ?').bind(matchId).first<{ entry_a: string; entry_b: string }>();
  if (!m) return;
  const text = `We may have found your Audio Twin! Open Audio Twin Finder to answer one quick question: ${env.WEB_ORIGIN}/me/`;
  await notify(env, m.entry_a, 'We may have found your Audio Twin', text);
  await notify(env, m.entry_b, 'We may have found your Audio Twin', text);
}

app.use('/api/me', auth);
app.use('/api/me/*', auth);
app.use('/api/match/*', auth);

function personOut(r: EntryRow, p: 't' | 's') {
  const g = (k: string) => (r as unknown as Record<string, unknown>)[`${p}_${k}`];
  return { city: g('city'), country: g('country'), age: g('age'), sign: g('sign'), listenTime: g('listen_time'), joinYear: g('join_year'), joinMonth: g('join_month') };
}

app.get('/api/me', async (c) => {
  const e = c.get('entry');
  const m = await activeMatchFor(c.env.DB, e.id);
  let match = null;
  if (m) {
    const iAmA = m.entry_a === e.id;
    const other = await c.env.DB.prepare('SELECT * FROM entries WHERE id = ?').bind(iAmA ? m.entry_b : m.entry_a).first<EntryRow>();
    if (other) {
      const myGift = iAmA ? m.a_gift_ok : m.b_gift_ok;
      const theirGift = iAmA ? m.b_gift_ok : m.a_gift_ok;
      const myHandle = iAmA ? m.a_handle_enc : m.b_handle_enc;
      const theirHandle = iAmA ? m.b_handle_enc : m.a_handle_enc;
      const bothShared = myHandle && theirHandle && myHandle !== DECLINED && theirHandle !== DECLINED;
      const sim = similarity(rowToHalves(e), rowTaste(e), rowToHalves(other), rowTaste(other));
      match = {
        state: m.state,
        kind: m.kind,
        percent: m.kind === 'exact' ? 100 : (m.similarity ?? sim?.percent ?? 0),
        sharedArtists: sim?.sharedArtists ?? 0,
        sharedSongs: sim?.sharedSongs ?? 0,
        requestedByMe: m.requested_by === e.id,
        // Pre-reveal: only the gift song from THEIR card (a song from MY top tracks).
        giftFromTheirCard: other.t_gift_song ? { song: other.t_gift_song, artist: other.t_gift_artist } : null,
        myGiftAnswer: myGift,
        waitingForThem: m.state === 'candidate' && myGift === 1 && theirGift == null,
        ...(m.state === 'confirmed' && {
          them: personOut(other, 's'),
          myHandle: myHandle ? (myHandle === DECLINED ? DECLINED : await decrypt(myHandle, c.env.ENC_KEY)) : null,
          theyDeclined: theirHandle === DECLINED,
          theirHandle: bothShared ? await decrypt(theirHandle!, c.env.ENC_KEY) : null,
        }),
      };
    }
  }
  return c.json({
    status: e.status,
    hasEmail: !!e.email_enc,
    expiresAt: e.expires_at,
    twin: { ...personOut(e, 't'), giftSong: e.t_gift_song, giftArtist: e.t_gift_artist },
    self: personOut(e, 's'),
    taste: rowTaste(e),
    explore: !!e.explore_opt_in,
    match,
  });
});

app.patch('/api/me', async (c) => {
  const e = c.get('entry');
  const parsed = editSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Some details look wrong.', issues: parsed.error.issues }, 400);
  if (parsed.data.twin.country === parsed.data.self.country) return c.json({ error: 'Audio Twins live in different countries.' }, 400);
  const today = now().slice(0, 10);
  const count = e.edits_day === today ? e.edits_count : 0;
  if (count >= 3) return c.json({ error: 'You can edit your card 3 times a day. Try again tomorrow.' }, 429);

  // Editing withdraws any pending candidate (stops field-by-field probing, prd.md §6.6).
  const m = await activeMatchFor(c.env.DB, e.id);
  if (m?.state === 'confirmed') return c.json({ error: 'You have a confirmed twin. Use "Not my twin" first if you need to change your card.' }, 409);
  if (m) {
    const t0 = now();
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM matches WHERE id = ?').bind(m.id),
      c.env.DB.prepare("UPDATE entries SET status = 'active', updated_at = ? WHERE id IN (?, ?) AND status = 'matched'").bind(t0, m.entry_a, m.entry_b),
    ]);
    await matchAndNotify(c.env, m.entry_a === e.id ? m.entry_b : m.entry_a);
  }

  const cols: Record<string, unknown> = {
    ...personColumns('t', parsed.data.twin), t_gift_song: parsed.data.twin.giftSong, t_gift_artist: parsed.data.twin.giftArtist,
    ...personColumns('s', parsed.data.self), ...tasteColumns(parsed.data.taste), edits_day: today, edits_count: count + 1, updated_at: now(),
  };
  const keys = Object.keys(cols);
  await c.env.DB.prepare(`UPDATE entries SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => cols[k]), e.id).run();
  await matchAndNotify(c.env, e.id, { similar: true });
  return c.json({ ok: true });
});

// Update only the poster's own top 5 lists (doesn't touch the card or any match).
app.post('/api/me/taste', async (c) => {
  const e = c.get('entry');
  const parsed = tasteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Up to 5 artists and 5 songs, please.' }, 400);
  const t = tasteColumns(parsed.data);
  await c.env.DB.prepare('UPDATE entries SET top_artists = ?, top_songs = ?, updated_at = ? WHERE id = ?').bind(t.top_artists, t.top_songs, now(), e.id).run();
  return c.json({ ok: true });
});

app.post('/api/me/explore', async (c) => {
  const e = c.get('entry');
  const { optIn } = (await c.req.json().catch(() => ({}))) as { optIn?: boolean };
  await c.env.DB.prepare('UPDATE entries SET explore_opt_in = ?, updated_at = ? WHERE id = ?').bind(optIn ? 1 : 0, now(), e.id).run();
  return c.json({ ok: true, explore: !!optIn });
});

app.post('/api/me/pause', async (c) => {
  const e = c.get('entry');
  const { paused } = (await c.req.json().catch(() => ({}))) as { paused?: boolean };
  if (paused && e.status === 'active') {
    await c.env.DB.prepare("UPDATE entries SET status = 'paused', updated_at = ? WHERE id = ?").bind(now(), e.id).run();
  } else if (!paused && e.status === 'paused') {
    await c.env.DB.prepare("UPDATE entries SET status = 'active', updated_at = ? WHERE id = ?").bind(now(), e.id).run();
    await matchAndNotify(c.env, e.id, { similar: true });
  } else if (paused && e.status === 'matched') {
    return c.json({ error: 'Close your current match first ("Not my twin"), then pause.' }, 409);
  }
  return c.json({ ok: true });
});

// Hard delete: entry, matches (cascade), magic tokens (cascade). Immediate (prd.md §9.1).
app.delete('/api/me', async (c) => {
  const e = c.get('entry');
  const m = await activeMatchFor(c.env.DB, e.id);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM matches WHERE entry_a = ? OR entry_b = ?').bind(e.id, e.id),
    c.env.DB.prepare('DELETE FROM magic_tokens WHERE entry_id = ?').bind(e.id),
    c.env.DB.prepare('DELETE FROM entries WHERE id = ?').bind(e.id),
  ]);
  if (m) {
    const other = m.entry_a === e.id ? m.entry_b : m.entry_a;
    await c.env.DB.prepare("UPDATE entries SET status = 'active', updated_at = ? WHERE id = ? AND status = 'matched'").bind(now(), other).run();
    await matchAndNotify(c.env, other);
  }
  return c.json({ ok: true, message: 'Your card and everything linked to it has been deleted.' });
});

async function myMatch(c: C) {
  const e = c.get('entry');
  const m = await activeMatchFor(c.env.DB, e.id);
  return m ? { e, m, side: m.entry_a === e.id ? ('a' as const) : ('b' as const) } : null;
}

app.post('/api/match/gift', async (c) => {
  const ctx = await myMatch(c);
  if (!ctx || ctx.m.state !== 'candidate') return c.json({ error: 'No pending match.' }, 404);
  const { answer } = (await c.req.json().catch(() => ({}))) as { answer?: 'yes' | 'no' };
  if (answer !== 'yes' && answer !== 'no') return c.json({ error: 'Answer yes or no.' }, 400);
  if (answer === 'no') {
    await closeMatch(c.env, ctx.m);
    return c.json({ state: 'rejected' });
  }
  const col = ctx.side === 'a' ? 'a_gift_ok' : 'b_gift_ok';
  await c.env.DB.prepare(`UPDATE matches SET ${col} = 1, updated_at = ? WHERE id = ?`).bind(now(), ctx.m.id).run();
  const r = await c.env.DB.prepare(
    "UPDATE matches SET state = 'confirmed', updated_at = ? WHERE id = ? AND a_gift_ok = 1 AND b_gift_ok = 1 AND state = 'candidate'",
  ).bind(now(), ctx.m.id).run();
  if (r.meta.changes) {
    await bumpStat(c.env.DB, 'matches');
    const text = `It's confirmed: you found your Audio Twin! See what matched and choose whether to say hi: ${c.env.WEB_ORIGIN}/me/`;
    await notify(c.env, ctx.m.entry_a, 'You found your Audio Twin', text);
    await notify(c.env, ctx.m.entry_b, 'You found your Audio Twin', text);
    return c.json({ state: 'confirmed' });
  }
  return c.json({ state: 'candidate' });
});

app.post('/api/match/handle', async (c) => {
  const ctx = await myMatch(c);
  if (!ctx || ctx.m.state !== 'confirmed') return c.json({ error: 'No confirmed match.' }, 404);
  const body = (await c.req.json().catch(() => ({}))) as { handle?: string; decline?: boolean };
  let value = DECLINED;
  if (!body.decline) {
    const h = handleSchema.safeParse(body.handle);
    if (!h.success) return c.json({ error: h.error.issues[0]?.message ?? 'Invalid handle.' }, 400);
    value = await encrypt(h.data, c.env.ENC_KEY);
  }
  const col = ctx.side === 'a' ? 'a_handle_enc' : 'b_handle_enc';
  await c.env.DB.prepare(`UPDATE matches SET ${col} = ?, updated_at = ? WHERE id = ?`).bind(value, now(), ctx.m.id).run();
  const otherHandle = ctx.side === 'a' ? ctx.m.b_handle_enc : ctx.m.a_handle_enc;
  if (value !== DECLINED && otherHandle && otherHandle !== DECLINED) {
    const otherId = ctx.side === 'a' ? ctx.m.entry_b : ctx.m.entry_a;
    await notify(c.env, otherId, 'Your Audio Twin said hi', `Your Audio Twin shared their handle with you: ${c.env.WEB_ORIGIN}/me/`);
  }
  return c.json({ ok: true });
});

app.post('/api/match/reject', async (c) => {
  const ctx = await myMatch(c);
  if (!ctx) return c.json({ error: 'No match.' }, 404);
  await closeMatch(c.env, ctx.m);
  return c.json({ ok: true });
});

app.post('/api/match/report', async (c) => {
  const ctx = await myMatch(c);
  if (!ctx) return c.json({ error: 'No match.' }, 404);
  const body = (await c.req.json().catch(() => ({}))) as { reason?: string; note?: string };
  const reason = ['fake', 'harassment', 'underage', 'other'].includes(body.reason ?? '') ? body.reason! : 'other';
  const note = (body.note ?? '').toString().slice(0, 280).replace(/[<>]/g, '');
  await c.env.DB.prepare('INSERT INTO reports (id, match_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), ctx.m.id, reason, note, now()).run();
  await closeMatch(c.env, ctx.m);
  return c.json({ ok: true });
});

// ---------- similar matches (prd.md §6.7) ----------
// Only a percentage and which fields lined up are shown. Never the other person's details.
// `ref` is an encrypted, short-lived pointer so entry ids are never exposed.

async function similarFor(env: Env, me: EntryRow) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM entries WHERE status = 'active' AND id != ? AND s_country != ? ORDER BY updated_at DESC LIMIT 400",
  ).bind(me.id, me.s_country).all<EntryRow>();
  const mine = rowToHalves(me);
  const myTaste = rowTaste(me);
  const out: { other: EntryRow; sim: NonNullable<ReturnType<typeof similarity>> }[] = [];
  let best = 0;
  for (const r of results) {
    const sim = similarity(mine, myTaste, rowToHalves(r), rowTaste(r));
    if (!sim) continue;
    if (await env.DB.prepare('SELECT 1 FROM closed_pairs WHERE pair_hash = ?').bind(await pairHash(me.id, r.id)).first()) continue;
    best = Math.max(best, sim.percent);
    if (sim.percent >= SIMILAR_MIN) out.push({ other: r, sim });
  }
  return {
    items: out.sort((a, b) => b.sim.percent - a.sim.percent).slice(0, 5),
    eligible: results.length, // active cards from other countries that were compared
    best,                     // highest score among them, even below the threshold (a number only)
  };
}

app.use('/api/similar', auth);
app.use('/api/similar/*', auth);

app.get('/api/similar', async (c) => {
  const e = c.get('entry');
  if (e.status !== 'active') return c.json({ items: [], eligible: 0, best: 0, threshold: SIMILAR_MIN });
  const { items, eligible, best } = await similarFor(c.env, e);
  return c.json({
    eligible, best, threshold: SIMILAR_MIN,
    items: await Promise.all(items.map(async ({ other, sim }) => ({
      ref: await encrypt(JSON.stringify({ id: other.id, by: e.id, exp: Date.now() + 3_600_000 }), c.env.ENC_KEY),
      percent: sim.percent,
      fields: sim.fields,
      sharedArtists: sim.sharedArtists,
      sharedSongs: sim.sharedSongs,
    }))),
  });
});

app.post('/api/similar/request', async (c) => {
  const e = c.get('entry');
  if (e.status !== 'active') return c.json({ error: 'Close your current match first.' }, 409);
  const { ref } = (await c.req.json().catch(() => ({}))) as { ref?: string };
  let target: { id: string; by: string; exp: number };
  try { target = JSON.parse(await decrypt(ref ?? '', c.env.ENC_KEY)); } catch { return c.json({ error: 'That suggestion has expired. Refresh the list.' }, 400); }
  if (target.by !== e.id || target.exp < Date.now()) return c.json({ error: 'That suggestion has expired. Refresh the list.' }, 400);
  const other = await c.env.DB.prepare("SELECT * FROM entries WHERE id = ? AND status = 'active'").bind(target.id).first<EntryRow>();
  if (!other) return c.json({ error: 'They’re no longer available. Try another.' }, 409);
  const sim = similarity(rowToHalves(e), rowTaste(e), rowToHalves(other), rowTaste(other));
  if (!sim || sim.percent < SIMILAR_MIN) return c.json({ error: 'No longer a close match.' }, 409);
  const id = await pairHash(e.id, other.id);
  if (await c.env.DB.prepare('SELECT 1 FROM closed_pairs WHERE pair_hash = ?').bind(id).first()) return c.json({ error: 'Not available.' }, 409);
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO matches (id, entry_a, entry_b, score_ab, score_ba, state, kind, similarity, requested_by, a_gift_ok, created_at, updated_at)
       SELECT ?, ?, ?, 0, 0, 'candidate', 'similar', ?, ?, 1, ?, ?
       WHERE (SELECT COUNT(*) FROM entries WHERE id IN (?, ?) AND status = 'active') = 2
       ON CONFLICT(id) DO NOTHING`,
    ).bind(id, e.id, other.id, sim.percent, e.id, t, t, e.id, other.id),
    c.env.DB.prepare(
      `UPDATE entries SET status = 'matched', updated_at = ? WHERE id IN (?, ?) AND status = 'active'
         AND EXISTS (SELECT 1 FROM matches WHERE id = ? AND state = 'candidate')`,
    ).bind(t, e.id, other.id, id),
  ]);
  await notify(c.env, other.id, 'Someone might be your Audio Twin', `A ${sim.percent}% match asked to connect. Nothing is shared unless you say yes: ${c.env.WEB_ORIGIN}/me/`);
  return c.json({ ok: true });
});

// ---------- Taste Explorer (opt-in, taste only) ----------
// Shows ONLY: an alias, country, own top artists/songs and a taste score. Never city, age, sign,
// listening time, join date, twin-card fields or ids. You must be opted in (and have taste lists) to browse.

app.use('/api/explore', auth);
app.get('/api/explore', async (c) => {
  const e = c.get('entry');
  if (!e.explore_opt_in) return c.json({ error: 'Turn on Explore to browse, so it\u2019s fair both ways.' }, 403);
  const mine = rowTaste(e);
  if (!mine.artists.length && !mine.songs.length) return c.json({ error: 'Add your top artists or songs first.' }, 403);
  const { results } = await c.env.DB.prepare(
    "SELECT id, s_country, top_artists, top_songs FROM entries WHERE explore_opt_in = 1 AND status IN ('active','matched') AND id != ? ORDER BY updated_at DESC LIMIT 500",
  ).bind(e.id).all<{ id: string; s_country: string; top_artists: string; top_songs: string }>();
  const rows = await Promise.all(results.map(async (r) => {
    const t = rowTaste(r as unknown as EntryRow);
    if (!t.artists.length && !t.songs.length) return null;
    const score = tasteCompatibility(mine, t);
    return { alias: 'Listener ' + (await sha256(r.id + c.env.PEPPER)).slice(0, 4).toUpperCase(), country: r.s_country, artists: t.artists, songs: t.songs, ...score };
  }));
  const list = rows.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.percent - a.percent || b.sharedArtists - a.sharedArtists);
  return c.json({ total: list.length, items: list.slice(0, 40) });
});

// ---------- world map: aggregate counts only ----------
// Countries with fewer than MAP_MIN cards are hidden so nobody can be singled out.
const MAP_MIN = 3;
app.get('/api/map', async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT s_country AS country, COUNT(*) AS n FROM entries WHERE status != 'pending_verify' GROUP BY s_country HAVING n >= ?",
  ).bind(MAP_MIN).all<{ country: string; n: number }>();
  return c.json({ countries: results, minPerCountry: MAP_MIN }, 200, { 'Cache-Control': 'public, max-age=300' });
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});

// ---------- cron (prd.md §6.5, §9.1) ----------

export async function scheduled(_event: ScheduledEvent, env: Env) {
  const t = now();
  // Sunset / expiry purge.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM matches WHERE entry_a IN (SELECT id FROM entries WHERE expires_at <= ?) OR entry_b IN (SELECT id FROM entries WHERE expires_at <= ?)').bind(t, t),
    env.DB.prepare('DELETE FROM magic_tokens WHERE expires_at <= ? OR entry_id IN (SELECT id FROM entries WHERE expires_at <= ?)').bind(t, t),
    env.DB.prepare('DELETE FROM entries WHERE expires_at <= ?').bind(t),
    // Unverified cards older than 2 days are dropped.
    env.DB.prepare("DELETE FROM entries WHERE status = 'pending_verify' AND created_at <= ?").bind(new Date(Date.now() - 2 * 86_400_000).toISOString()),
  ]);
  // Safety-net re-match of unmatched active entries.
  const { results } = await env.DB.prepare("SELECT id FROM entries WHERE status = 'active' ORDER BY updated_at DESC LIMIT 500").all<{ id: string }>();
  for (const r of results) await matchAndNotify(env, r.id);
}

export default { fetch: app.fetch, scheduled };
