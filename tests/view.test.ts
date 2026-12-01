import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { formatMoves, kingSquare, pgnOf } from "../src/client/view";

describe("move list", () => {
  it("numbers the moves in pairs", () => {
    expect(formatMoves(["e4", "e5", "Nf3"])).toBe("1. e4 e5 2. Nf3");
  });

  it("is empty before the first move", () => {
    expect(formatMoves([])).toBe("");
  });
});

describe("king square", () => {
  it("kings start on e1 and e8", () => {
    const game = new Chess();
    expect([kingSquare(game, "w"), kingSquare(game, "b")]).toEqual(["e1", "e8"]);
  });

  it("finds a king that has moved", () => {
    expect(kingSquare(new Chess("8/8/8/8/8/8/8/K6k w - - 0 1"), "b")).toBe("h1");
  });
});

describe("game record", () => {
  it("rebuilds the record of fool's mate", () => {
    expect(pgnOf(["f3", "e5", "g4", "Qh4#"])).toContain("1. f3 e5 2. g4 Qh4#");
  });
});
