import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { kingSquare, lastRows, pgnOf } from "../src/client/view";

describe("score sheet", () => {
  const moves = Array.from({ length: 25 }, (_, i) => `m${i + 1}`);

  it("keeps the last ten rows; row n holds plies 2n-1 and 2n", () => {
    const rows = lastRows(moves, 10);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toEqual({ number: 4, white: "m7", black: "m8" });
  });

  it("leaves Black's cell empty when Black has not moved yet", () => {
    expect(lastRows(moves, 10)[9]).toEqual({ number: 13, white: "m25", black: "" });
  });

  it("returns everything while the game is short", () => {
    expect(lastRows(["e4", "e5"], 10)).toEqual([{ number: 1, white: "e4", black: "e5" }]);
    expect(lastRows([], 10)).toEqual([]);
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
