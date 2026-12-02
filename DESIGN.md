# Design

World: **Wrapped-inspired, own brand.** The night-violet ground carries flat, loud colour fields and heavy rounded type. The scene is a phone at night, thumb-scrolling Wrapped stories, so the page is dark. Never use Spotify green, Spotify logos or Spotify's fonts.

## Tokens (web/app/globals.css `:root`)
- Ground: `--ink #140f24`, raised `--ink-2 #1f1836`, lines `--ink-3 #2c2350`
- Text: `--text #f5f1ff`, secondary `--text-dim #c9bfe6`
- Fields: `--tangerine #ff6b3d` (your card), `--lilac #b9a1ff` (their card / you), `--acid #e6ff55` (actions, promises, found), `--pink #ff5ea8` (accent only)
- Text on bright fields is always `--ink`.
- Type: Figtree (variable, self-hosted in `web/public/fonts`). Display 900, tracking -0.035em. Body 1.0625rem/1.55.
- Radius: 10 / 18 / 28 / pill. Motion: `cubic-bezier(0.16,1,0.3,1)`.

## Signature
- **The twin card**: a tilted colour slab (city large; age, sign, listening time and join date as a list; gift song in a chip). Cards always come in pairs that point at each other.
- **Reveal**: answers stay hidden until both people say yes. The confirmed view opens with a clip-path and blur reveal, then a "your card said ↔ they said" table with ticks (✓ exact, ~ close).
- Primary buttons are acid pills. Secondary buttons are outlined pills.
