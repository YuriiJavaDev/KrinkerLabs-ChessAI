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

## Stockfish

The build (`tools/build.mjs`) copies a single-thread WebAssembly build from the `stockfish` npm package into `dist/client/stockfish/` together with its license files. If the package is missing, the build continues and the computer mode reports that the computer is unavailable. See `THIRD_PARTY.md` for the license duties.

## Deploy

`npm run deploy` publishes to Cloudflare (`wrangler.toml`). Every change goes through its own branch and a pull request.
