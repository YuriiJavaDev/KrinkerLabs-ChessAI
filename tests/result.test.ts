import { describe, expect, it } from "vitest";
import { pgnOf, resultOf } from "../src/client/view";

describe("game result in the record", () => {
  it("names the winner the PGN way: 1-0 for White, 0-1 for Black, * while nobody has won", () => {
    expect(resultOf("w")).toBe("1-0");
    expect(resultOf("b")).toBe("0-1");
    expect(resultOf(null)).toBe("*");
  });

  it("puts the result in the Result tag and after the last move when Black resigns after 1. e4 e5", () => {
    const pgn = pgnOf(["e4", "e5"], "1-0");
    expect(pgn).toContain('[Result "1-0"]');
    expect(pgn.endsWith("1. e4 e5 1-0")).toBe(true);
  });

  it("records a resignation before any move", () => {
    const pgn = pgnOf([], "0-1");
    expect(pgn).toContain('[Result "0-1"]');
    expect(pgn.trimEnd().endsWith("0-1")).toBe(true);
  });

  it("leaves an unfinished game open with *", () => {
    const pgn = pgnOf(["d4"]);
    expect(pgn).toContain('[Result "*"]');
    expect(pgn.endsWith("1. d4 *")).toBe(true);
  });
});
