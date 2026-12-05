import { describe, expect, it } from "vitest";
import { MAX_MESSAGE_LENGTH, parseClientMessage } from "../src/server/message";
import { isAllowedOrigin } from "../src/server/origin";
import { MessageRate } from "../src/server/rate";
import { resignationOf } from "../src/server/resign";
import { claimSeat, hashKey, type SeatHashes } from "../src/server/seats";

const KEY = "ab".repeat(32);

describe("messages from a browser", () => {
  it("accepts a join with or without a seat key", () => {
    expect(parseClientMessage(JSON.stringify({ type: "join" }))).toEqual({ type: "join" });
    expect(parseClientMessage(JSON.stringify({ type: "join", key: KEY }))).toEqual({ type: "join", key: KEY });
  });

  it("drops a seat key that is not 64 hex digits instead of trusting it", () => {
    expect(parseClientMessage(JSON.stringify({ type: "join", key: "x".repeat(64) }))).toEqual({ type: "join" });
    expect(parseClientMessage(JSON.stringify({ type: "join", key: { $gt: "" } }))).toEqual({ type: "join" });
  });

  it("accepts a move between two squares, with a promotion piece when given", () => {
    expect(parseClientMessage(JSON.stringify({ type: "move", from: "e2", to: "e4" }))).toEqual({ type: "move", from: "e2", to: "e4" });
    expect(parseClientMessage(JSON.stringify({ type: "move", from: "b7", to: "b8", promotion: "q" }))).toEqual({ type: "move", from: "b7", to: "b8", promotion: "q" });
  });

  it("reads the time control and the name of a join, and drops values that are not allowed", () => {
    expect(parseClientMessage(JSON.stringify({ type: "join", time: 300, name: " Юрий " }))).toEqual({ type: "join", time: 300, name: "Юрий" });
    expect(parseClientMessage(JSON.stringify({ type: "join", time: 7, name: "<>" }))).toEqual({ type: "join" });
    expect(parseClientMessage(JSON.stringify({ type: "join", time: "300" }))).toEqual({ type: "join" });
  });

  it("accepts a new name (or none) and a flag claim", () => {
    expect(parseClientMessage(JSON.stringify({ type: "name", name: "Anna" }))).toEqual({ type: "name", name: "Anna" });
    expect(parseClientMessage(JSON.stringify({ type: "name", name: "" }))).toEqual({ type: "name", name: null });
    expect(parseClientMessage(JSON.stringify({ type: "flag", side: "w" }))).toEqual({ type: "flag" });
  });

  it("accepts a resignation and keeps nothing else from it", () => {
    expect(parseClientMessage(JSON.stringify({ type: "resign", seat: "b" }))).toEqual({ type: "resign" });
  });

  it("refuses squares off the board, a king as promotion piece, unknown types and broken JSON", () => {
    expect(parseClientMessage(JSON.stringify({ type: "move", from: "e9", to: "e4" }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "move", from: "b7", to: "b8", promotion: "k" }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "takeback" }))).toBeNull();
    expect(parseClientMessage("{")).toBeNull();
    expect(parseClientMessage("null")).toBeNull();
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull();
  });

  it("refuses a message longer than the limit", () => {
    const padded = JSON.stringify({ type: "join", pad: "x".repeat(MAX_MESSAGE_LENGTH) });
    expect(parseClientMessage(padded)).toBeNull();
  });
});

describe("seats", () => {
  const free = (): SeatHashes => ({ w: null, b: null });

  it("gives the first player a seat and a key, and stores only the key's hash", async () => {
    const seats = free();
    const claim = await claimSeat(seats, undefined, () => 0);
    expect(claim.seat).toBe("w");
    expect(claim.key).toHaveLength(64);
    expect(seats.w).toBe(await hashKey(claim.key as string));
    expect(seats.w).not.toBe(claim.key);
  });

  it("draws the first colour at random and gives the second player the other one", async () => {
    const seats = free();
    const first = await claimSeat(seats, undefined, () => 0.99);
    const second = await claimSeat(seats, undefined, () => 0.99);
    expect(first.seat).toBe("b");
    expect(second.seat).toBe("w");
  });

  it("gives a returning player the same seat for the same key, without a new key", async () => {
    const seats = free();
    const first = await claimSeat(seats, undefined, () => 0);
    const again = await claimSeat(seats, first.key);
    expect(again).toEqual({ seat: "w" });
  });

  it("lets a third visitor only watch, even with a made-up key", async () => {
    const seats = free();
    await claimSeat(seats, undefined);
    await claimSeat(seats, undefined);
    expect(await claimSeat(seats, KEY)).toEqual({ seat: null });
    expect(await claimSeat(seats, undefined)).toEqual({ seat: null });
  });

  it("hashes with SHA-256 (published value of the empty string)", async () => {
    expect(await hashKey("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
});

describe("pages that may open a game", () => {
  const url = "https://krinkerlabs-chess.java69ed.workers.dev/ws/abcdefgh";

  it("allows the site and the worker's own pages", () => {
    expect(isAllowedOrigin("https://krinkerlabs.com", url)).toBe(true);
    expect(isAllowedOrigin("https://krinkerlabs-chess.java69ed.workers.dev", url)).toBe(true);
  });

  it("refuses other sites, look-alike hosts and a missing origin", () => {
    expect(isAllowedOrigin("https://evil.example", url)).toBe(false);
    expect(isAllowedOrigin("https://krinkerlabs.com.evil.example", url)).toBe(false);
    expect(isAllowedOrigin("http://krinkerlabs.com", url)).toBe(false);
    expect(isAllowedOrigin(null, url)).toBe(false);
  });

  it("reads a comma-separated list with spaces and trailing slashes", () => {
    const allowed = "https://krinkerlabs.com/, https://yuriijavadev.github.io";
    expect(isAllowedOrigin("https://yuriijavadev.github.io", url, allowed)).toBe(true);
  });
});

describe("message rate", () => {
  it("allows the limit within a window, refuses the next one and starts again in a new window", () => {
    const rate = new MessageRate(3, 1000);
    expect([0, 10, 20, 30].map((t) => rate.allow(t))).toEqual([true, true, true, false]);
    expect(rate.allow(1000)).toBe(true);
  });
});

describe("resigning", () => {
  const going = { ready: true, over: false, resigned: null };

  it("lets a seated player resign while the game is going, whoever is to move", () => {
    expect(resignationOf({ ...going, seat: "w" })).toBe("w");
    expect(resignationOf({ ...going, seat: "b" })).toBe("b");
  });

  it("does not let a watcher resign, nor anyone before the opponent has come", () => {
    expect(resignationOf({ ...going, seat: null })).toBe("not_your_turn");
    expect(resignationOf({ ...going, seat: "w", ready: false })).toBe("not_your_turn");
  });

  it("refuses a resignation after mate, a draw or an earlier resignation", () => {
    expect(resignationOf({ ...going, seat: "w", over: true })).toBe("game_over");
    expect(resignationOf({ ...going, seat: "b", resigned: "w" })).toBe("game_over");
  });
});
