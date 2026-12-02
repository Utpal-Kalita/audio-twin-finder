# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js static export (`/web`) hosted on Vercel Hobby, talking to a Cloudflare Worker API (`/worker`) with D1. Free tiers only.

## Users

People aged 16–35 who just got their Spotify Wrapped 2026 and saw an anonymous "Audio Twin" card. They mostly arrive on a phone from an Instagram or TikTok link, curious whether their twin is also looking. Their job: post what their card says in under a minute, then come back to find out whether they matched.

## Product Purpose

An opt-in board where two people who were anonymously paired as Audio Twins can find each other. Each person posts their twin card plus the same details about themselves. When two posts describe each other, both are told, confirm a gift song, and can choose to swap a contact handle. Success means real twins finding each other without anyone being exposed.

## Positioning

The site never searches, browses or reveals anyone. A match needs both cards to point at each other, and every reveal step needs both people's consent. Posting your card on social media can't offer that.

## Operating Context

- Visitors come right after seeing Wrapped, usually on a phone with the twin card screenshot in their camera roll.
- They return later through a private link (bookmark or email) to check their status.
- The match reveal is an emotional, shareable moment.
- All data is deleted at a fixed sunset date (default 90 days after launch).

## Capabilities and Constraints

- Card fields: city and country, age, star sign, usual listening time, Spotify join month and year, gift song and artist.
- Two-way scoring, a gift-song confirmation, mutual handle exchange, pause, immediate hard delete, and report or block.
- Users must be 16+. No real names. Nothing is public.
- Not affiliated with Spotify: no Spotify logos, green-on-black look or "Wrapped" branding.
- Open decision: the exact listening-time labels on the 2026 card.

## Brand Commitments

- The name "Audio Twin Finder" is final.
- Voice: warm and playful, but trustworthy and plain-spoken about privacy.
- The visual identity is its own and must never imitate Spotify.

## Evidence on Hand

There are no users, testimonials, press or real stats yet. Don't fabricate any. Landing page counters come only from `/api/stats`.

## Product Principles

1. Consent before curiosity: nothing is shown to anyone unless both sides chose it.
2. One minute to post: every extra field or step has to earn its place.
3. Honest odds: say plainly that your twin may never post.
4. Leave no trace: minimum data, real deletion, and a sunset date.

## Accessibility & Inclusion

Mobile-first, touch targets of at least 44px, WCAG AA contrast, works with reduced motion, and plain language for an international audience.
