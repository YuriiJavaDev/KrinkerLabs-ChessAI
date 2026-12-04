// Checks and measurements for the built-in engine. Run with Node 22.6 or newer:
//   node --experimental-strip-types tools/engine-check.ts perft
//   node --experimental-strip-types tools/engine-check.ts match
import { Board, perft } from "../src/engine/board.ts";
import { START_FEN, moveToUci } from "../src/engine/constants.ts";
import { Searcher } from "../src/engine/search.ts";
import { seededRandom } from "../tests/engine-helpers.ts";

const PERFT: Array<[string, string, number[]]> = [
  ["start", START_FEN, [20, 400, 8902, 197281, 4865609]],
  ["kiwipete", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862, 4085603]],
  ["position 3", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238, 674624]],
  ["position 4", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467, 422333]],
  ["position 5", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379, 2103487]],
  ["position 6", "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", [46, 2079, 89890, 3894594]],
];

function runPerft(): void {
  const board = new Board();
  for (const [name, fen, expected] of PERFT) {
    board.setFen(fen);
    const got = expected.map((_, i) => perft(board, i + 1));
    console.log(name, got.every((n, i) => n === expected[i]) ? "ok" : `MISMATCH got ${got.join(",")}`);
  }
}

interface Player {
  maxDepth: number;
  timeMs: number;
}

/** Plays one game from a random opening; returns 1 if the first player won, 0 for a draw, -1 if it lost. */
function playGame(first: Player, second: Player, firstIsWhite: boolean, opening: string[]): number {
  const searchers = [new Searcher(), new Searcher()];
  const players = [first, second];
  for (const s of searchers) s.board.setFen(START_FEN);
  for (const uci of opening) for (const s of searchers) s.board.playUci(uci);
  for (let ply = opening.length; ply < 240; ply += 1) {
    const board = searchers[0].board;
    if (board.legalMoves().length === 0) {
      if (!board.inCheck()) return 0;
      const whiteMated = board.side === 0;
      return whiteMated === firstIsWhite ? -1 : 1;
    }
    if (board.halfmove >= 100 || board.repetitions() >= 3 || board.insufficientMaterial()) return 0;
    const turn = (board.side === 0) === firstIsWhite ? 0 : 1;
    const result = searchers[turn].search(players[turn]);
    for (const s of searchers) s.board.playUci(moveToUci(result.move));
  }
  return 0;
}

function match(name: string, a: Player, b: Player, openings: number): void {
  const random = seededRandom(99);
  let win = 0;
  let draw = 0;
  let loss = 0;
  for (let i = 0; i < openings; i += 1) {
    const board = new Board();
    board.setFen(START_FEN);
    const opening: string[] = [];
    for (let k = 0; k < 6; k += 1) {
      const moves = board.legalMoves();
      const move = moves[Math.floor(random() * moves.length)];
      opening.push(moveToUci(move));
      board.makeMove(move);
    }
    for (const white of [true, false]) {
      const r = playGame(a, b, white, opening);
      if (r > 0) win += 1;
      else if (r < 0) loss += 1;
      else draw += 1;
    }
  }
  const games = win + draw + loss;
  console.log(`${name}: +${win} =${draw} -${loss} (${((100 * (win + draw / 2)) / games).toFixed(0)}% of points in ${games} games)`);
}

function speed(): void {
  const searcher = new Searcher();
  for (const [label, fen] of [["start position", START_FEN], ["busy middlegame", PERFT[1][1]]] as const) {
    searcher.board.setFen(fen);
    searcher.clear();
    const t0 = performance.now();
    const r = searcher.search({ maxDepth: 40, timeMs: 3000 });
    const seconds = (performance.now() - t0) / 1000;
    console.log(`${label}: depth ${r.depth}, ${Math.round(r.nodes / seconds)} nodes per second`);
  }
}

const mode = process.argv[2] ?? "perft";
if (mode === "perft") runPerft();
else if (mode === "speed") speed();
else if (mode === "match") {
  const games = Number(process.argv[3] ?? 4);
  match("200 ms per move vs 50 ms per move", { maxDepth: 40, timeMs: 200 }, { maxDepth: 40, timeMs: 50 }, games);
  match("full search 100 ms vs plain 2-ply search", { maxDepth: 40, timeMs: 100 }, { maxDepth: 2, timeMs: 1000 }, games);
}
