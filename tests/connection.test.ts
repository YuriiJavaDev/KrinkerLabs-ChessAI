import { describe, expect, it } from "vitest";
import { retryDelay } from "../src/client/connection";
import { newRoomId, socketUrl } from "../src/client/server";
import { roomIdOf } from "../src/server/room-path";

describe("game server address", () => {
  it("on the site the socket is next to the page, answered by the site's worker", () => {
    expect(socketUrl("room1234", "https://krinkerlabs.com/play/chess/#room1234")).toBe("wss://krinkerlabs.com/play/chess/ws/room1234");
    expect(socketUrl("room1234", "https://krinkerlabs.com/play/chess/index.html?x=1")).toBe("wss://krinkerlabs.com/play/chess/ws/room1234");
  });

  it("from the game's own worker or a local run the socket is at /ws/", () => {
    expect(socketUrl("room1234", "http://localhost:8787/")).toBe("ws://localhost:8787/ws/room1234");
  });

  it("both servers find the game id at the end of the address", () => {
    expect(roomIdOf("/play/chess/ws/room1234")).toBe("room1234");
    expect(roomIdOf("/ws/room1234")).toBe("room1234");
    expect(roomIdOf("/ws/a b")).toBeNull();
    expect(roomIdOf("/play/chess/")).toBeNull();
  });

  it("makes invitation ids the server accepts, different each time", () => {
    const ids = Array.from({ length: 50 }, newRoomId);
    expect(ids.every((id) => roomIdOf(`/ws/${id}`) === id)).toBe(true);
    expect(new Set(ids).size).toBe(50);
  });
});

describe("reconnection", () => {
  it("waits 1, 2, 4, 8 seconds and then no more than 15", () => {
    expect([0, 1, 2, 3, 4, 10].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 15000, 15000]);
  });
});
