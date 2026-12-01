import { describe, expect, it } from "vitest";
import { formatClock, GameClock } from "../src/client/clock";

describe("game clock", () => {
  it("only the running side loses time", () => {
    const clock = new GameClock(300_000);
    clock.start("w", 0);
    expect(clock.remaining("w", 10_000)).toBe(290_000);
    expect(clock.remaining("b", 10_000)).toBe(300_000);
  });

  it("switching stops one side and starts the other", () => {
    const clock = new GameClock(300_000);
    clock.start("w", 0);
    clock.switchTo("b", 10_000);
    expect(clock.remaining("w", 50_000)).toBe(290_000);
    expect(clock.remaining("b", 20_000)).toBe(290_000);
    expect(clock.active).toBe("b");
  });

  it("stopping freezes both sides", () => {
    const clock = new GameClock(60_000);
    clock.start("b", 0);
    clock.stop(5_000);
    expect(clock.active).toBeNull();
    expect(clock.remaining("b", 99_000)).toBe(55_000);
  });

  it("reports the side that ran out of time", () => {
    const clock = new GameClock(1_000);
    clock.start("w", 0);
    expect(clock.flagged(500)).toBeNull();
    expect(clock.flagged(1_500)).toBe("w");
  });
});

describe("clock display", () => {
  it("shows minutes and seconds", () => {
    expect(formatClock(125_000)).toBe("2:05");
    expect(formatClock(600_000)).toBe("10:00");
    expect(formatClock(0)).toBe("0:00");
  });

  it("rounds up so 0:00 means the time is gone", () => {
    expect(formatClock(999)).toBe("0:01");
  });
});
