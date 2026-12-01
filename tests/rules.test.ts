import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { statusOf } from "../src/shared/status";

/** Counts leaf positions; the expected numbers are published perft values, not this code's own output. */
function perft(game: Chess, depth: number): number {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const m of game.moves({ verbose: true })) {
    game.move({ from: m.from, to: m.to, promotion: m.promotion });
    nodes += perft(game, depth - 1);
    game.undo();
  }
  return nodes;
}

describe("move generation (perft)", () => {
  it("start position", () => {
    const counts = [1, 2, 3].map((depth) => perft(new Chess(), depth));
    expect(counts).toEqual([20, 400, 8902]);
  });

  it("position with castling and many captures", () => {
    const fen = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
    expect([1, 2].map((depth) => perft(new Chess(fen), depth))).toEqual([48, 2039]);
  });

  it("endgame with en passant and discovered checks", () => {
    const fen = "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1";
    expect([1, 2, 3].map((depth) => perft(new Chess(fen), depth))).toEqual([14, 191, 2812]);
  });
});

describe("game status", () => {
  it("fool's mate is checkmate", () => {
    const game = new Chess();
    for (const san of ["f3", "e5", "g4", "Qh4#"]) game.move(san);
    expect(statusOf(game)).toBe("checkmate");
  });

  it("king and queen against a cornered king is stalemate, so a draw", () => {
    expect(statusOf(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"))).toBe("draw");
  });

  it("a lone check is reported as check", () => {
    expect(statusOf(new Chess("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1"))).toBe("check");
  });
});
