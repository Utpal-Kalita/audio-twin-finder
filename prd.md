# PRD: Audio Twin Finder

> Status: Draft v1 · Owner: TBD · Last updated: 2026-12-02
> Build target: a working MVP in 1–2 days, running entirely on free tiers.

---

## 1. Pitch and problem

**One-line pitch:** Spotify told you that you have an Audio Twin somewhere in the world. Audio Twin Finder helps you meet them, but only if they want to be found too.

**Problem.** Spotify Wrapped 2026 pairs each listener with an anonymous "Audio Twin" in another country. The twin card shows only a few details: city, age, star sign, usual listening time, Spotify join date and a "gift song" from the twin's top tracks. Spotify offers no way to contact your twin. People are curious and are already posting their cards on social media, hoping their twin sees them. That is a messy, public and low-odds way to search.

**Solution.** This is a small, opt-in matchmaking board. You post two things:
1. **Your twin card** (what Spotify told you about your twin).
2. **Your own matching details** (the same fields about you, so your twin's card can match you).

When two posts describe each other, both people are told they matched. Each can then choose whether to share a contact handle. Nothing is ever shown publicly.

---

## 2. Goals and non-goals

### Goals
- Let two people who are mutual Audio Twins find each other with **mutual, explicit consent**.
- Make posting take **under 60 seconds** on a phone.
- Keep false matches low by asking for **two-way agreement** between entries, not a one-sided lookup.
- Collect the **minimum data**, let users **delete everything anytime**, and require **no real names**.
- Run for **$0** on the Vercel and Cloudflare free tiers.
- Ship in **1–2 days** while Wrapped is trending.

### Non-goals
- No identifying, guessing or de-anonymizing Spotify users. No scraping Spotify, social media or anywhere else.
- No public directory, browsing or search of other people's entries.
- No in-app chat or messaging. We only exchange the handles users choose to share.
- No claim to be affiliated with Spotify. We use no Spotify logos and no look-alike branding.
- No general "find people with similar taste" social network.
- No monetization at launch: no ads, no trackers and no sale of data.

---

## 3. Target users

| Segment | Description | What they want |
|---|---|---|
| **Curious Wrapped sharers** (primary) | 16–35, already sharing Wrapped on Instagram or TikTok | A fun "did I find them?" moment to share |
| **Music connectors** | Want a pen-pal or music friend abroad | A real contact with someone of similar taste |
| **Privacy-cautious curious users** | Interested, but wary of strangers | Proof that nothing is public and that they control what is shared |

**Age:** users must be **18+**. The product leads to a contact exchange with a stranger; see §9.

---

## 4. User stories

**Posting**
- As a user, I can enter the details from my twin card in under a minute, so that I can start searching quickly.
- As a user, I can optionally upload a screenshot of my card, so that my twin can later verify the match is real.
- As a user, I can enter my own city, age, star sign, listening time and join date, so that my twin's post can match me.
- As a user, I can post without giving my real name.

**Matching**
- As a user, I get an email (or see on my status page) when a mutual match is found.
- As a user, I can see why we matched (which fields lined up), so that I can judge whether it's real.
- As a user, I can confirm or reject a match. "Not my twin" closes it for both sides.

**Sharing contact**
- As a user, I can choose a handle to share (Instagram, Discord, email and so on). It is revealed only if **both** people choose to share.
- As a user, I can see my twin's handle only after we have both opted in.

**Control**
- As a user, I can pause my entry so that it stops matching.
- As a user, I can delete my entry and all related data in one click, with immediate effect.
- As a user, I can block or report a match.

---

## 5. Feature scope

### MVP (launch)
1. **Landing page** explaining the idea, how matching works and the privacy promise.
2. **Post-your-card form** (twin card plus your own details), with an optional screenshot.
3. **Email magic link** to verify the email, which is the only account.
4. **Matching engine** that runs on every new post and on a nightly re-scan.
5. **Status page** (reached by magic link) showing your entry, any matches and the controls.
6. **Match reveal** showing the matched fields side by side, with confirm or reject.
7. **Mutual handle exchange.** Handles are revealed only after both sides opt in.
8. **Delete my data** (hard delete), plus **pause**.
9. **Report and block** on any match.
10. **Basic abuse limits**: Cloudflare Turnstile, plus rate limits per IP and per email.
11. **Auto-expiry**: all entries are deleted 90 days after launch (configurable, but set by default).

### Later
- **Login with Spotify** (OAuth) as an alternative to email, which also verifies that the person is a real Spotify user (see §8).
- **Gift-song check with Spotify**: with the user's permission, check that the twin's gift song is in your top tracks, to strengthen the match.
- Screenshot OCR to auto-fill the form.
- A shareable match card image ("We found each other!") with no personal details on it.
- Localization (ES, PT-BR, DE, FR, JA, ID).
- "Near-miss" hints ("3 entries match 4 of 5 fields; check that your details are correct"), without showing anyone's data.
- Stats page ("12,400 posts, 830 twins found"), aggregated counts only.

---

## 6. Matching logic

### 6.1 Key idea: two-way agreement

Each entry has two halves:

- **T (twin card):** what Spotify showed *me* about *my twin*.
- **S (self):** the same fields about *me*, which is what *my twin's* card shows.

Entries A and B match only if **both directions agree**:

```
match(A, B) ⇔ fits(A.T, B.S) AND fits(B.T, A.S) AND A.country ≠ B.country
```

A one-sided fit (A's card describes B, but B's card does not describe A) is **never** a match. This rule removes most false matches and makes it pointless to "look someone up": you only match someone who is also looking for you.

### 6.2 Fields and how each is compared

| Field | Twin card (T) | Self (S) | Comparison |
|---|---|---|---|
| City | Free text plus autocomplete → normalized `city_id` (GeoNames ID) and country | Same | Exact `city_id`. If one side has only free text, a normalized-string fallback, scored lower. |
| Age | Integer | Integer | Within ±1 year (birthdays may differ from Spotify's snapshot) |
| Star sign | Enum (12) | Enum (12) | Exact |
| Usual listening time | Enum, exactly as the card shows it (e.g. *Morning / Afternoon / Evening / Late night*; confirm the real labels at launch) | Same enum. The user picks what *their own* card would say, or their best guess | Exact. Adjacent buckets are a soft match. |
| Spotify join date | Month and year (or year only, if that is all the card shows) | Month and year (found under Account → Spotify profile, or from memory) | Same month or year. If one side has only a year, compare the year. |
| Gift song | Song title and artist (track picked from a Spotify search box in a later version; free text in the MVP) | **Not entered.** Instead, at reveal: "Is *[song]* one of your top tracks?" | Confirmation step only (see 6.4) |

### 6.3 Scoring

For each direction, add up the field points:

| Field | Points (exact) | Points (soft) |
|---|---|---|
| City | 3 | 1.5 (string fallback) |
| Join date | 3 (month and year) | 2 (year only) |
| Age | 2 (exact) | 1 (±1) |
| Star sign | 1 | — |
| Listening time | 1 | 0.5 (adjacent) |

Maximum: **10 per direction**.

**A candidate match needs:**
- City **and** star sign to match exactly in **both** directions (hard gates, applied cheaply through indexes).
- Each direction scoring **≥ 8 / 10**.
- Countries that differ (Spotify pairs you with someone in another country).

**Ties and ambiguity.** If an entry has more than one candidate, rank them by combined score. If the top two are within 1 point of each other, **show neither automatically**. Mark the entry "possible matches, needs confirmation" and show each pair a stricter gift-song check before revealing anything. **An entry can have at most one active match at a time.**

### 6.4 Confirmation step (stopping false matches)

A score-based candidate is **not yet a match**. Both users see a minimal pre-reveal:

> "We may have found your twin! Before we show anything: is **'[gift song from their card]'** one of your top songs this year?" ☐ Yes ☐ No ☐ Not sure

- Both answer **Yes** → **Confirmed match** → reveal (§11.3).
- Either answers **No** → candidate discarded for both, and that pair is never suggested again.
- **Not sure** → the user may view their screenshot comparison (if both uploaded screenshots), then must say Yes or No.

The pre-reveal shows **only the gift song** that the other person's card listed. That song is effectively the user's own data, so it reveals nothing about the other person.

### 6.5 Running the match
- **On post** (Worker): query candidates `WHERE s_city_id = :my_t_city AND t_city_id = :my_s_city AND s_sign = :my_t_sign AND t_sign = :my_s_sign AND status='active'`, then score them in code.
- **Nightly cron** (Worker cron trigger): re-scan entries that were edited or still unmatched, as a safety net.
- Use idempotent match IDs: `hash(min(idA,idB), max(idA,idB))`.

### 6.6 Anti-gaming
- You cannot query or search. The only output is "you have a match" for **your own** entry.
- A fake entry built to "catch" someone must also guess that person's **own** card details about the faker, which is very unlikely.
- Limits: one active entry per verified email; 3 edits per day; Turnstile on submit.
- Edits reset any pending candidate, which stops field-by-field probing.

### 6.7 Close matches (added after testing with a real 2026 card)
Real-world finding: the 2026 twin card shows **city, age, star sign, usual listening time and join month and year, but no gift song**. So:
- The gift song is **optional**. When it's missing, the confirmation step asks "Their card points at you. Want to see the details?"
- Users can add their **own Wrapped top 5 artists and top 5 songs** (optional, never shown to anyone).
- When there's no exact two-way match, `/api/similar` lists up to 5 **close matches ≥ 60%**:
  `compatibility = 75% × min(card fit A→B, card fit B→A) + 25% × shared top artists and songs`. Using the weaker direction stops a lopsided pair from hiding behind an average. This is a ranking score, not a probability, and the UI calls it a "compatibility score". Without taste lists, the score is the card fit alone.
- Each close match shows only the percentage, which fields lined up (✓/✗) and the number of shared picks. It never shows the other person's values. "Ask to connect" creates a candidate. The other person must say yes before anything is revealed (same reveal and handle flow as §6.4). Suggestions are encrypted references that expire after 1 hour, so entry ids are never exposed.

### 6.11 Growth helpers (cold start)
- **Waiting count:** "You're one of N listeners waiting for their twin" (real count of active cards, from `/api/stats.waiting`).
- **Why there's no match:** the screen tells apart "no cards yet from other countries" and "compared with N listeners; your closest is X%, and we show matches from 60%" (`/api/similar` returns `eligible` and `best`, which are numbers only).
- **Invite:** the phone's share menu (or a copied link) with the site link only, never card details.
- **Country list:** the top 8 countries under the map, from the same counts as the map (3+ cards only).
- **Share card:** a 1080×1920 PNG drawn on the device: top artist, top song, the poster's own country, twin status ("still searching…" / "found, 82% compatible"), the site link and a QR code. It never includes the twin's details. No genre or "personality" label, because we don't collect that data.

### 6.10 Right after posting, and staying informed
- After posting, the status page leads with the result: **"We found N close matches"** (list below) or **"You're in. No match yet."**, with "we'll email you when an exact twin or someone with similar music taste posts" (or "check back here" without an email).
- When a card goes live (or is edited or resumed), everyone it is a close match for gets an email: "Someone 63% compatible just posted…". Each pair is emailed about only once, and each person gets at most one close-match email per day. Exact matches email as before.
- This runs when a card is posted, not in the nightly sweep, which keeps it within the free plan's limits on computing time.

### 6.9 Fill from screenshots (OCR)
- Users can pick their Audio Twin, "Your top artists" and "Your top songs" screenshots. **tesseract.js reads them in the browser**, so images are never uploaded. Every field stays editable, and manual entry still works.
- The type of slide is detected from its text. Songs get a second OCR pass over only the text column (right of the album covers).
- Tested on real 2026 slides: the twin card and top artists were 100% correct, and all 5 song titles came through (with Wrapped's own truncation, which matching tolerates by prefix).
- Server-side engines such as RapidOCR were considered and rejected for the MVP: they don't run on Workers, and they would require uploading screenshots.

### 6.8 World map (landing page)
A map of **countries, not people**: one dot per country, sized by the number of cards (`/api/map`). A country appears only once it has **3 or more** cards, so no dot can single out a person. There are no cities and no live per-person pins.

---

### 6.12 Taste Explorer (opt-in)

A way to see listeners with similar taste while waiting for an Audio Twin. It shows **taste only** and is **off by default**.

- **Opt-in:** an unticked checkbox on the post form (shown only when you've entered top artists or songs), or the "Turn on Explore" button on `/explore`. You can turn it off ("Hide me") at any time.
- **Fair both ways:** you can only browse while you're listed yourself, and only if you've given top artists or songs.
- **What a listing shows:** an alias derived from a peppered hash ("Listener 7F3A"), country, top 5 artists and songs, and a taste-match % (artists 60% / songs 40%, overlap ÷ shorter list). Names you share are highlighted.
- **Never shown:** city, age, star sign, listening time, join date, gift song, email, handle, or anything from the twin card. No messaging, no profile pages, no search.
- **Limits:** up to 40 listings, most similar first; only active or matched cards. Paused, hidden or deleted cards drop out immediately.
- **Edit my top 5:** `/explore` has a small form (`POST /api/me/taste`) that changes only the taste lists.
- **API:** `POST /api/me/explore {optIn}`, `GET /api/explore` (auth required). Migration `0004_explore.sql` adds `entries.explore_opt_in`.

## 7. Data model

Cloudflare **D1** (SQLite). All timestamps are UTC.

### `entries`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT (ULID) | Primary key |
| `email_hash` | TEXT | SHA-256 of the lowercased email plus a server pepper (for dedup and lookup) |
| `email_enc` | TEXT | Email encrypted with AES-GCM (key in a Worker secret), used only to send notifications |
| `status` | TEXT | `pending_verify` · `active` · `paused` · `matched` · `deleted` |
| `t_city_id` / `t_city_text` / `t_country` | INT / TEXT / TEXT | Twin card city |
| `t_age` | INT | |
| `t_sign` | TEXT | Enum |
| `t_listen_time` | TEXT | Enum |
| `t_join_year` / `t_join_month` | INT / INT (nullable) | |
| `t_gift_song` / `t_gift_artist` | TEXT | |
| `s_city_id` / `s_city_text` / `s_country` | INT / TEXT / TEXT | Self |
| `s_age` | INT | |
| `s_sign` | TEXT | |
| `s_listen_time` | TEXT | |
| `s_join_year` / `s_join_month` | INT / INT (nullable) | |
| `screenshot_key` | TEXT (nullable) | R2 object key. Never public. |
| `top_artists` / `top_songs` | TEXT (JSON) | The poster's own top 5, normalized. Optional, never shown. |
| `edits_today` | INT | Rate limit |
| `created_at` / `updated_at` / `expires_at` | TEXT | `expires_at` defaults to the global sunset date |

Indexes: `(s_city_id, s_sign, status)`, `(t_city_id, t_sign, status)`, `email_hash` (unique where status ≠ deleted).

### `matches`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | `hash(sorted entry ids)` |
| `entry_a` / `entry_b` | TEXT | Foreign keys, ON DELETE CASCADE |
| `score_ab` / `score_ba` | REAL | |
| `state` | TEXT | `candidate` · `confirmed` · `rejected` · `blocked` · `reported` |
| `a_gift_ok` / `b_gift_ok` | INT (nullable) | Answers to the gift-song check |
| `a_handle_enc` / `b_handle_enc` | TEXT (nullable) | Encrypted. Each side sees the other's only once both are set. |
| `created_at` / `updated_at` | TEXT | |

### `magic_tokens`
| `token_hash` | `entry_id` | `purpose` (`verify`/`login`) | `expires_at` (15 min) | `used_at` |

### `reports`
| `id` | `match_id` | `reporter_entry` | `reason` (enum plus 280 characters) | `created_at` |

**Not stored:** real names, IP addresses (beyond short-lived rate-limit counters in KV with a 1-hour TTL), user agents, Spotify user IDs (until OAuth is added), analytics identifiers and location beyond city.

---

## 8. Auth

### MVP: email magic link, with no passwords and no accounts
1. The user submits the form along with their email. The entry is created as `pending_verify`.
2. We email a one-time link (15-minute expiry, single use, only the token's hash is stored).
3. Clicking it sets status to `active`, runs matching and sets a session cookie (an HttpOnly, Secure, SameSite=Lax JWT signed with a Worker secret, lasting 30 days, scoped to that one entry).
4. A returning user requests a new link from "Manage my entry".

Why email: it is the minimum we need to tell someone they matched, it prevents throwaway spam and it needs no username or password. Email goes through **Gmail SMTP** (an app password, sent from the Worker over STARTTLS). All mail types (sign-in links, match alerts, close-match alerts) share one cap of **100 mails per UTC day** (`MAIL_DAILY_CAP`). Close-match alerts may use at most **30** of those per day (`MAIL_SIMILAR_DAILY_CAP`), so sign-in links are never starved. A close-match alert blocked by either cap isn't marked as sent, so it can go out on a later day.

**Fallback if email limits are hit:** a "no email" mode. The user gets a private **secret link** (a 128-bit token) to bookmark and checks it for matches, with no notifications.

### Later: Login with Spotify
- Use OAuth Authorization Code with PKCE and the scopes `user-read-email` and `user-top-read`.
- **Spotify's API does not expose the Audio Twin**, so OAuth is only for:
  - signing in instead of using email,
  - verifying the user is a real Spotify user (less spam),
  - optionally checking "is the twin's gift song in my top tracks?" automatically, with the user's consent. This would replace the manual Yes/No in §6.4.
- Store only a hash of the Spotify user ID. Never store access tokens beyond the request (no refresh tokens kept).
- New Spotify apps start in **development mode, limited to 25 users**. A public launch needs Spotify's extended-quota approval, which takes time and is not guaranteed. That is why OAuth is a "later" feature.

---

## 9. Privacy, consent and safety ⭐

This is the most important section. If something here conflicts with a feature, the feature loses.

### 9.1 Principles
1. **Opt-in only.** The only people in the system are those who posted their own entry and verified their email. We never create, import, scrape or infer entries.
2. **Mutual consent at every step.** A match needs both entries to agree. The reveal needs both to confirm the gift song. A handle is revealed only if both choose to share.
3. **Nothing public, ever.** No browsable list, no search and no public profile pages. Screenshots are never served publicly.
4. **Minimum data.** City-level location only. Age as a number. No names, no photos of people, no birthdays, no phone numbers required.
5. **Easy, real deletion.** One-click delete is a hard delete of the entry, matches (cascaded), tokens, screenshot in R2 and handles. It runs immediately, not "within 30 days".
6. **Time-limited.** All data is auto-deleted at the sunset date (default: 90 days after launch), which is stated clearly on the landing page.
7. **Not Spotify.** Clear text says: "Not affiliated with, endorsed by or connected to Spotify." There are no Spotify logos, no green-on-black copy of their style and no "Wrapped" in the domain name.

### 9.2 Consent UX
- Before submitting, there are three separate, unchecked checkboxes:
  - ☐ I'm 18 or older.
  - ☐ I understand my details are used only to find my twin, and I can delete them anytime.
  - ☐ I understand that if we match, my twin will see the details from my card that matched (city, age, sign, listening time, join date).
- Plain-language privacy notice (one screen long, not legalese) linked from the form.
- The handle-sharing step has a clear warning: "Only share a handle you're comfortable giving a stranger. We recommend a username, not your phone number or home address."

### 9.3 What each person can see
| Stage | What you see about the other person |
|---|---|
| Before a match | Nothing. Not even that they exist. |
| Candidate | Only the gift song from *their* card, which is really a song from *your* top tracks |
| Confirmed match | Their self details (city, age, sign, listening time, join month and year), shown side by side with your card |
| Both shared handles | Their chosen handle |
| Screenshot | Optional. Shown only after a confirmed match, only if they ticked "show my screenshot to my confirmed twin", and with EXIF data stripped on upload. |

### 9.4 Screenshot handling
- Optional. Stored in **R2** (private bucket) and served only through a Worker that checks the session and the match state.
- Re-encoded on the client (canvas → WebP) before upload, which strips EXIF and GPS data. Maximum 2 MB.
- Upload page tip: "Crop out your username, profile picture and notifications."
- Deleted along with the entry.

### 9.5 Safety
- **Report and block** on every match screen. A block is permanent for the pair. A report freezes the match and queues it for review.
- **Moderation:** at MVP scale, a simple admin page behind Cloudflare Access (free for up to 50 users). Free-text fields are limited to song, artist and handle, and are length-capped and stripped of HTML.
- **Handle validation:** rejects phone numbers and street addresses (regex heuristics) with a friendly warning.
- **Minors:** 18+ age gate. Self-declared ages under 18 are rejected. If the twin card says the twin is under 18, we refuse matching for that entry with a kind message.
- **Abuse limits:** Turnstile, one active entry per email, edit rate limits, and per-IP submission rate limits (in KV, 1-hour TTL, IP hashed).
- **No dark patterns:** no "boost your visibility", no countdown pressure, no stored contact without consent.

### 9.6 Legal basics
- Privacy policy and terms (short, plain language) live before launch.
- GDPR/UK GDPR: the lawful basis is **consent**; access and deletion are self-serve; data is minimized; there is a sunset date. Cloudflare and Vercel act as processors, under their standard data processing agreements.
- Data location: D1 and R2 default regions. The policy notes that data may be processed internationally.
- Spotify trademarks: we mention "Spotify" only as a factual description ("for your Spotify Wrapped Audio Twin card"), with a disclaimer.

---

## 10. Tech stack and architecture

```
 ┌──────────────────────┐      HTTPS/JSON       ┌───────────────────────────────┐
 │  Vercel (Hobby)      │ ───────────────────▶  │ Cloudflare Worker (API)       │
 │  Next.js static/SSG  │                       │  • /api/entries  (POST/PATCH/DEL)
 │  Tailwind            │ ◀───────────────────  │  • /api/auth/magic (POST/GET) │
 │  Turnstile widget    │                       │  • /api/matches/*             │
 └──────────────────────┘                       │  • /api/screenshot (signed)   │
                                                │  • Cron: nightly re-match +   │
                                                │          expiry purge         │
                                                └───┬──────────┬──────────┬─────┘
                                                    │          │          │
                                                 ┌──▼──┐   ┌───▼──┐   ┌───▼───┐
                                                 │ D1  │   │  KV  │   │  R2   │
                                                 │(SQL)│   │rate- │   │screen-│
                                                 └─────┘   │limits│   │ shots │
                                                           └──────┘   └───────┘
                                                Email: Gmail SMTP, 100/day cap
```

| Layer | Choice | Free-tier limits that matter |
|---|---|---|
| Frontend | Next.js (static export) on **Vercel Hobby** | 100 GB bandwidth per month. Hobby is for non-commercial use, which suits this product. |
| API | **Cloudflare Workers** (Hono router) | 100k requests per day, 10 ms CPU per request |
| Database | **Cloudflare D1** | 5 GB, 5M rows read per day, 100k rows written per day |
| Rate limits | **Workers KV** | 100k reads and 1k writes per day. A write limit is tight, so use the Workers Rate Limiting binding or D1 instead if needed. |
| Files | **Cloudflare R2** | 10 GB, 1M Class A operations per month, no egress fees |
| Bot protection | **Cloudflare Turnstile** | Free |
| Email | **Gmail SMTP** (app password) | Capped at **100 mails per day** across all mail types (the main bottleneck) |
| Cities | GeoNames `cities15000` subset, bundled as static JSON for autocomplete | — |
| Admin | Cloudflare Access in front of `/admin` | Free for up to 50 seats |

**Why this split:** Vercel serves a static, cacheable UI. All state and secrets live in one Worker beside D1 and R2, which keeps latency low and avoids cross-cloud database calls. CORS is locked to the Vercel domain.

**Capacity estimate:** a post takes about 3 writes (entry, token, match candidates); a status check takes about 2 reads. 20k posts per day ≈ 60k writes, which fits D1's free tier. **Email is the bottleneck at 100 per day.** Fallbacks, in order: (1) the secret-link mode with no email, (2) MailChannels or another free relay, (3) a paid tier only if the project takes off (outside the $0 scope).

**Repo layout**
```
/web        Next.js app (Vercel)
/worker     Hono API, wrangler.toml, D1 migrations
/shared     zod schemas + enums (cities, signs, listening times)
```

---

## 11. UI/UX outline

Tone: playful, warm, music-y, using our **own** visual identity (not Spotify green and black). Mobile-first; most traffic comes from Instagram and TikTok on phones.

### 11.1 Landing page (one scroll tells the whole story)
1. **Hero:** "Somewhere out there is your Audio Twin. Let's see if they're looking for you too." CTA: **Post my twin card**.
2. **How it works** (3 steps, with illustrations):
   1. Post what your twin card says, plus the same details about you.
   2. Your twin posts theirs.
   3. When both cards point at each other, we tell you both. You choose whether to say hi.
3. **Privacy promise:** "Nothing is public. Nobody can search for you. Delete anytime. Everything is gone on [sunset date]."
4. **Live counter** (aggregated): "X cards posted · Y twins found".
5. **FAQ:** "Is this Spotify?" (No.) "Why do you need my own details?" "What does my twin see?" "What if it's the wrong person?"
6. **Footer:** disclaimer, privacy policy, terms, delete my data.

### 11.2 Post-your-card flow (target: under 60 seconds)
- **Step 1, Your twin card:** city (autocomplete), age, star sign (icon grid), listening time (chips), join month and year, gift song and artist. Optional screenshot upload with the "crop it" tip.
- **Step 2, About you:** "Your twin's card shows these things about you." City, age, sign, listening time, join date. Help text explains where to find the join date.
- **Step 3, Consent and email:** the three checkboxes, email, Turnstile, **Post**.
- **Step 4, Check your inbox:** "Click the link to activate your card." A "No email? Use a secret link instead" option is available as a fallback.
- **Status page:** "Your card is live 🎧 We're listening for your twin." Buttons: edit, pause, delete.

### 11.3 Match reveal
1. Email or status page: "We may have found your twin!" (nothing else).
2. **Gift-song check** (§6.4).
3. **Reveal:** a satisfying animation, then a side-by-side view, "Your card said ↔ They said", with ticks on each matching field. The gift songs are shown both ways.
4. **Say hi?** Enter the handle you want to share (with the safety tip), or choose "I'd rather not". Status shows "Waiting for your twin…" until both have shared.
5. **Handles revealed**, plus an optional shareable "We found each other" image with no personal details.
6. **Not my twin** and **Report** stay visible on every step.

### 11.4 Empty and edge states
- No match yet: encouragement plus "Share the site so your twin sees it", with a share sheet.
- Rejected: "No worries, we'll keep listening."
- Expired or deleted: a clear confirmation that the data is gone.

---

## 12. Success metrics and launch plan

### Metrics (privacy-safe: aggregate counts in D1 only; no third-party analytics; Cloudflare Web Analytics, which is cookieless, is fine)
| Metric | Target (first 2 weeks) |
|---|---|
| Verified posts | 5,000 |
| Landing → posted conversion | ≥ 15% |
| Candidate → confirmed match rate | ≥ 70% (lower suggests the matching is too loose) |
| Confirmed matches | 100 or more |
| Both-shared-handles rate (of confirmed) | ≥ 40% |
| Reports per confirmed match | < 2% |
| Deletion requests handled successfully | 100% |
| Monthly cost | $0 |

### Launch plan
| When | What |
|---|---|
| **Day 1 morning** | Repo, D1 schema, Worker endpoints (entries, magic link, match), Turnstile |
| **Day 1 afternoon** | Next.js form, status page, reveal flow, delete |
| **Day 2 morning** | Privacy policy and terms, disclaimer, rate limits, screenshot upload, cron jobs, admin page |
| **Day 2 afternoon** | Seed testing with friends (no fake entries go into prod), confirm the real twin-card labels, launch |
| **Launch** | Post on X, Threads, TikTok and Reddit music subs with a "find your twin" video. Encourage people to share the site link instead of their raw card details. |
| **Week 1** | Watch the email quota, false-match reports and abuse. Tune the score threshold. |
| **Day 90** | Sunset: purge all data and replace the site with a thank-you page and the aggregate stats. |

---

## 13. Risks and open questions

### Risks
| Risk | Impact | Mitigation |
|---|---|---|
| **Low density**: your twin never uses the site | Most users never match | Set expectations honestly. Make sharing easy. The aggregate counter adds FOMO. |
| **Email free tier (100 per day)** | Verification emails stall | Secret-link fallback. Batch match notifications into a daily digest. Alternative relay. |
| **False matches** | Two strangers wrongly connected | Two-way agreement, a hard city and sign gate, the gift-song check, ambiguity holds, reject or report |
| **Self details are guesses** (e.g. own listening time, join month) | Missed matches | Soft scoring on those fields. Allow year-only join dates. Tips on where to find them. |
| **Spotify trademark or terms complaint** | Takedown | Neutral name and branding, a clear disclaimer, no API use in the MVP, quick response to any request |
| **Harassment or unwanted contact** | Real harm | Mutual opt-in for handles, handle-type warnings, report and block, 18+ gate, no public data |
| **Fake entries or trolling** | Spam, probing | Verified email, Turnstile, one entry per email, edit limits, no search surface |
| **Screenshots leaking personal information** | Privacy harm | Optional, private, EXIF stripped, crop tip, visible only to the confirmed twin and only with permission |
| **Sudden viral spike** | Free-tier caps hit | Static frontend on a CDN. Graceful "we're busy, try later" message. D1 read caching. |

### Open questions
1. What are the **exact labels** on the 2026 twin card for listening time and join date (month and year, or year only)? This affects the enums and scoring.
2. Is the Spotify pairing **always mutual** (if I'm your twin, are you mine)? If not, two-way agreement could miss real one-sided pairs. One option is a weaker "one-way match" mode, still with mutual consent before any reveal.
3. Is the twin's city always in a **different country**, or only usually? This decides whether the country check is a hard rule.
4. ~~Should the age floor be 16 or 18?~~ Decided: **18** (Utpal, Dec 3 2026).
5. Is the sunset 90 days, or "until Wrapped 2027"?
6. Is email or the secret link the default, given the 100-emails-per-day cap?
7. Do we offer handle **types** (Instagram, Discord, email) as a dropdown, or free text?
8. Name and domain: confirm there are no trademark conflicts (avoid "Spotify" and "Wrapped" in the domain).
