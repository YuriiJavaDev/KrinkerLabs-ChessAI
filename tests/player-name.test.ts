import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH, cleanName } from "../src/server/player-name";

describe("player names", () => {
  it("keeps letters of any language, digits and simple marks", () => {
    expect(cleanName("Юрий")).toBe("Юрий");
    expect(cleanName("Anna-Maria O'Neil 2")).toBe("Anna-Maria O'Neil 2");
    expect(cleanName("יורי")).toBe("יורי");
  });

  it("drops markup and control characters and squeezes spaces", () => {
    expect(cleanName("<b>Bob</b>")).toBe("b Bob b");
    expect(cleanName("  Tom \n\t Lee  ")).toBe("Tom Lee");
    expect(cleanName("a\u0000b")).toBe("a b");
  });

  it("cuts a long name to the limit and gives null for nothing usable", () => {
    expect(Array.from(cleanName("я".repeat(50)) as string)).toHaveLength(MAX_NAME_LENGTH);
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("<<>>")).toBeNull();
    expect(cleanName(42)).toBeNull();
  });
});
