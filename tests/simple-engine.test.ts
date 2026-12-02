import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { chooseMove } from "../src/client/simple-engine";

const first = (): number => 0;

describe("built-in engine", () => {
  it("plays mate in one (back-rank mate with the rook)", () => {
    const game = new Chess("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1");
    expect(chooseMove(game, 2, first)).toMatchObject({ from: "a1", to: "a8" });
  });

  it("takes an undefended queen", () => {
    const game = new Chess("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1");
    expect(chooseMove(game, 2, first)).toMatchObject({ from: "d1", to: "d5" });
  });

  it("always returns a legal move and leaves the game untouched", () => {
    const game = new Chess();
    const move = chooseMove(game, 2, first);
    expect(move).not.toBeNull();
    expect(game.moves({ verbose: true }).some((m) => m.from === move?.from && m.to === move?.to)).toBe(true);
    expect(game.fen()).toBe(new Chess().fen());
  });

  it("has no move in a stalemate", () => {
    expect(chooseMove(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), 2, first)).toBeNull();
  });
});
