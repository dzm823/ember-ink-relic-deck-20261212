# Ember & Ink

[![make.fun competition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/dzm823/ember-ink-relic-deck-20261212/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/dzm823/ember-ink-relic-deck-20261212/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

An entry for [Make the best roguelike deckbuilder game](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600) on make.fun.

A roguelike deckbuilder in a burning library. Climb eight rooms of branching
paths — battles, elites, rests, shops, treasure and mysteries — draft one of
three cards after every victory, collect relics, and unbind the Tome at the
top. Every enemy telegraphs its intent, so every turn is a plan: block the
big hit, burn the armored, spend energy where it counts.

## Play

Open `game/index.html` in a desktop browser. Pure static files, no network,
no build step. Add `?seed=1234` to replay a run.

- **Click a card, then a target** — attacks ask for a target; skills and
  powers resolve at once
- **Keys 1–9** — select a card from hand
- **Enter / E** — end turn (enemies then perform their shown intents)
- **Esc** — cancel targeting
- **Deck button** (top bar) — inspect your whole deck any time

24 cards (attacks, skills, powers, status cards), 10 relics, 9 enemy kinds
with intent patterns, Burn / Vulnerable / Weak / Strength / Block, card
upgrades at rests, a shop with card removal, mystery events, and a boss.

## Layout

- `game/index.html`, `game/style.css` — page frame and all styling
- `game/src/cards.js` — card pool, relics, enemies, deck helpers
- `game/src/map.js` — branching room-map generation, seeded RNG
- `game/src/combat.js` — turn engine: energy, draw, intents, statuses
- `game/src/render.js` — DOM rendering: cards, fighters, map, overlays
- `game/src/main.js` — run flow: title, rooms, rewards, shop, rest, events
- `game/src/audio.js` — synthesized WebAudio sound effects
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game running in headless Chrome
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged

MIT licensed; see `LICENSE`.
