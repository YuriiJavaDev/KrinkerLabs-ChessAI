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

`npm run deploy` publishes to Cloudflare (`wrangler.toml`). Every change goes through its own branch and a pull request.
