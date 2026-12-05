import { describe, expect, it } from "vitest";
import { retryDelay } from "../src/client/connection";
import { GAME_SERVER_HOST, newRoomId, socketUrl } from "../src/client/server";

describe("game server address", () => {
  it("uses the game worker from a copy of the game on krinkerlabs.com", () => {
    const place = { protocol: "https:", host: "krinkerlabs.com", hostname: "krinkerlabs.com" };
    expect(socketUrl("room123", place)).toBe(`wss://${GAME_SERVER_HOST}/ws/room123`);
  });

  it("uses the page's own host when the worker serves the page or it runs locally", () => {
    expect(socketUrl("room123", { protocol: "https:", host: GAME_SERVER_HOST, hostname: GAME_SERVER_HOST })).toBe(`wss://${GAME_SERVER_HOST}/ws/room123`);
    expect(socketUrl("room123", { protocol: "http:", host: "localhost:8787", hostname: "localhost" })).toBe("ws://localhost:8787/ws/room123");
  });

  it("makes invitation ids the server accepts, different each time", () => {
    const ids = Array.from({ length: 50 }, newRoomId);
    expect(ids.every((id) => /^[A-Za-z0-9_-]{16}$/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(50);
  });
});

describe("reconnection", () => {
  it("waits 1, 2, 4, 8 seconds and then no more than 15", () => {
    expect([0, 1, 2, 3, 4, 10].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
  });
});
