import { describe, expect, it } from "vitest";
import { seatKeyStore } from "../src/client/seat-key";

function memoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe("seat keys in one browser", () => {
  it("the first tab keeps its key in the browser, so a reload gets the same seat", () => {
    const storage = memoryStorage();
    seatKeyStore("room1234", true, storage).set("k1");
    expect(seatKeyStore("room1234", true, storage).get()).toBe("k1");
  });

  it("a second tab of the same browser shows no key and so becomes the other player", () => {
    const storage = memoryStorage();
    seatKeyStore("room1234", true, storage).set("k1");
    const second = seatKeyStore("room1234", false, storage);
    expect(second.get()).toBeUndefined();
    second.set("k2");
    expect(second.get()).toBe("k2"); // its own key for reconnecting while the tab is open
    expect(seatKeyStore("room1234", true, storage).get()).toBe("k1"); // the first tab's key is untouched
  });

  it("keeps the keys of different games apart and works without storage", () => {
    const storage = memoryStorage();
    seatKeyStore("roomA123", true, storage).set("a");
    expect(seatKeyStore("roomB123", true, storage).get()).toBeUndefined();
    const blocked = seatKeyStore("roomC123", true, null);
    blocked.set("c");
    expect(blocked.get()).toBe("c");
  });
});
