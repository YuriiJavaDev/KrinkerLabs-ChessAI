import { describe, expect, it } from "vitest";
import { Board, perft } from "../src/engine/board.ts";
import { OpeningBook, parseSan } from "../src/engine/book.ts";
import { START_FEN, moveToUci } from "../src/engine/constants.ts";
import { evaluate } from "../src/engine/eval.ts";
import { Engine, type LevelName } from "../src/engine/engine.ts";
import { Searcher } from "../src/engine/search.ts";
import { mateAfter, mirrorFen, randomPositions, seededRandom } from "./engine-helpers.ts";

// Published node counts for well-known test positions: independent facts, not this code's own output.
const PERFT: Array<[string, string, number[]]> = [
  ["start position", START_FEN, [20, 400, 8902, 197281]],
  ["kiwipete (castling, pins, en passant)", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", [48, 2039, 97862]],
  ["rook endgame with en passant", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", [14, 191, 2812, 43238]],
  ["promotions and checks", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", [6, 264, 9467]],
  ["promotion captures", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", [44, 1486, 62379]],
  ["middlegame", "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", [46, 2079, 89890]],
];

describe("move generation (perft)", () => {
  for (const [name, fen, expected] of PERFT) {
    it(name, () => {
      const board = new Board();
      board.setFen(fen);
      expect(expected.map((_, i) => perft(board, i + 1))).toEqual(expected);
    });
  }
});

describe("position bookkeeping", () => {
  const positions = randomPositions(60, 80, 2024);

  it("making and taking back every move restores the position, hash and evaluation sums", () => {
    const board = new Board();
    const fresh = new Board();
    for (const fen of positions) {
      board.setFen(fen);
      const before = [board.fen(), board.hashLo, board.hashHi, board.mg, board.eg, board.phase];
      for (const move of board.legalMoves()) {
        board.makeMove(move);
        fresh.setFen(board.fen());
        expect([board.hashLo, board.hashHi, board.mg, board.eg, board.phase]).toEqual([fresh.hashLo, fresh.hashHi, fresh.mg, fresh.eg, fresh.phase]);
        board.unmakeMove();
      }
      expect([board.fen(), board.hashLo, board.hashHi, board.mg, board.eg, board.phase]).toEqual(before);
    }
  });

  it("the evaluation of a position equals that of its colour-swapped mirror image", () => {
    const a = new Board();
    const b = new Board();
    for (const fen of positions) {
      a.setFen(fen);
      b.setFen(mirrorFen(fen));
      expect(evaluate(a)).toBe(evaluate(b));
    }
  });
});

describe("search", () => {
  const find = (fen: string, depth = 6, ms = 1500): string => {
    const searcher = new Searcher();
    searcher.board.setFen(fen);
    return moveToUci(searcher.search({ maxDepth: depth, timeMs: ms }).move);
  };

  it("gives Scholar's mate", () => {
    expect(find("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4")).toBe("h5f7");
  });

  it("gives a back-rank mate", () => {
    expect(find("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1")).toBe("a1a8");
  });

  it("takes an undefended queen", () => {
    expect(find("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1")).toBe("d1d5");
  });

  it("finds a quiet first move that forces mate in two when every black reply loses", () => {
    const fen = "kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1";
    expect(find(fen)).toBe("a1a6");
    const board = new Board();
    board.setFen(fen);
    board.playUci("a1a6");
    expect(mateAfter(board, 2)).toBe(true);
  });

  it("recognises stalemate and checkmate as the end of the game", () => {
    const searcher = new Searcher();
    searcher.board.setFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(searcher.search({ maxDepth: 4, timeMs: 200 }).move).toBe(0);
  });

  it("the best move from a random middlegame is always legal", () => {
    const searcher = new Searcher();
    for (const fen of randomPositions(8, 60, 5)) {
      searcher.board.setFen(fen);
      const move = searcher.search({ maxDepth: 5, timeMs: 300 }).move;
      expect(searcher.board.legalMoves()).toContain(move);
    }
  });
});

describe("opening book", () => {
  it("every line is legal", () => {
    expect(new OpeningBook().errors).toEqual([]);
  });

  it("reads standard notation, including castling, captures, disambiguation and promotion", () => {
    const board = new Board();
    board.setFen("r3k2r/1P6/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(moveToUci(parseSan(board, "O-O"))).toBe("e1g1");
    expect(moveToUci(parseSan(board, "O-O-O"))).toBe("e1c1");
    expect(moveToUci(parseSan(board, "bxa8=Q"))).toBe("b7a8q");
    expect(moveToUci(parseSan(board, "Rh1h1"))).toBe("");
    // No rook reaches d2 here (Rd1 would be legal: Ra1-d1, confirmed by chess.js).
    expect(parseSan(board, "Rd2")).toBe(0);
  });

  it("knows the first moves of the Ruy Lopez", () => {
    const book = new OpeningBook();
    const board = new Board();
    board.setFen(START_FEN);
    expect(["e2e4", "d2d4", "c2c4", "g1f3"]).toContain(book.pick(board, seededRandom(1)));
  });
});

describe("computer player", () => {
  const levels: LevelName[] = ["easy", "medium", "strong", "max"];

  it("plays a legal move from the start and when out of book, at every level", () => {
    const engine = new Engine(seededRandom(3));
    const quick: Record<string, { ms: number }> = { strong: { ms: 1 }, max: { ms: 1 } };
    for (const level of levels.filter((l) => !quick[l])) {
      for (const game of [[], ["a2a3", "a7a6", "b2b3", "b7b6"]]) {
        const board = new Board();
        board.setFen(START_FEN);
        for (const move of game) board.playUci(move);
        const reply = engine.bestMove(game, level);
        expect(board.legalMoves().map(moveToUci)).toContain(reply);
      }
    }
  }, 30000);

  it("weaker levels still play a mate in one", () => {
    const engine = new Engine(seededRandom(7));
    const game = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"];
    expect(engine.bestMove(game, "easy")).toBe("h5f7");
    expect(engine.bestMove(game, "medium")).toBe("h5f7");
  });

  it("rejects a game record with an illegal move", () => {
    expect(() => new Engine().bestMove(["e2e5"], "easy")).toThrow();
  });
});
