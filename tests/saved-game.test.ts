import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { restoreGame } from "../src/server/saved-game";

describe("a game read back from storage after the server restarts", () => {
  it("replays the stored moves", () => {
    expect(restoreGame({ moves: ["e4", "e5", "Nf3"] }).history()).toEqual(["e4", "e5", "Nf3"]);
  });

  it("opens a game saved before its first move (the record that broke rooms: PGN headers and no moves)", () => {
    const empty = new Chess().pgn();
    expect(empty.startsWith("[Event")).toBe(true);
    expect(restoreGame({ pgn: empty }).history()).toEqual([]);
  });

  it("reads an old PGN record with moves", () => {
    const old = new Chess();
    old.move("d4");
    old.move("d5");
    expect(restoreGame({ pgn: old.pgn() }).history()).toEqual(["d4", "d5"]);
  });

  it("starts from the beginning instead of failing on a broken record", () => {
    expect(restoreGame({ moves: ["e4", "Ke9"] }).history()).toEqual([]);
    expect(restoreGame({ pgn: "1. Zz9" }).history()).toEqual([]);
  });
});
