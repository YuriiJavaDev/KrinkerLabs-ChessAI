# KrinkerLabs-ChessAI

KRINKERLABS.CHESS: online chess in the browser, for two players or against Stockfish. Specification: `KrinkerlabsTechnicalSpecifications/chess/specification.md`.

## Layout

- `src/shared` - protocol types and game status, used by both sides.
- `src/server` - Cloudflare Worker and the `GameRoom` Durable Object (rules, colour draw, overwrite-save after every move).
- `src/client` - page, styles, board drawing, languages (en, uk, he with right-to-left, ru), Stockfish driver.
- `tests` - perft and status tests.

## Run

```
npm install
npm test
npm run dev
```

## Computer player

`src/engine` is our own engine and runs in a Web Worker (`engine-worker.js`): board with make and unmake, move generation checked against published perft numbers, iterative deepening search, evaluation, opening book. Levels: Easy, Medium, Strong, Maximum.

```
npm run engine-check -- perft     # move generation against published numbers
npm run engine-check -- speed     # nodes per second
npm run engine-check -- match 4   # self-play matches (needs Node 22.6 or newer)
```

An extra opening book can be built from games (for example the open Lichess database) with `tools/build-book.ts` and placed in `data/book.json`; the build copies it next to the game.

## Deploy

`npm run deploy` publishes the game as a worker of its own (`wrangler.toml`), only needed to try it apart from the site. Every change goes through its own branch and a pull request.

The site carries a copy of the page in `krinkerlabs.com/play/chess/` (`node tools/import-game.mjs chess <this repository>` in the site repository, after `npm run build` here). The build also makes `dist/server/chess-room.mjs`, the server of the online games in one file; the import copies it to the site's `worker/chess-room.mjs`, so the site's own worker runs the games and no separate worker is needed. The socket is always `ws/<game>` next to the page (`src/client/server.ts`); only the server's own pages (and, for the separate worker, the sites in `ALLOWED_ORIGINS`) may open it.

Safety of online games (seat keys, message checks, limits, clean-up of old games): see the specification, section «Сайт, онлайн и безопасность».
