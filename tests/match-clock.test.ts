import { describe, expect, it } from "vitest";
import { clockAfterMove, flaggedAt, leftAt, newMatchClock, readClock, stopClock, type MatchClock } from "../src/server/match-clock";

const FIVE_MIN = 300_000;
const start = () => newMatchClock(300) as MatchClock;

describe("online game clock", () => {
  it("gives no clock for 0 seconds and both sides the full time otherwise", () => {
    expect(newMatchClock(0)).toBeNull();
    expect(readClock(start(), 1_000)).toEqual({ left: { w: FIVE_MIN, b: FIVE_MIN }, running: null });
  });

  it("starts with White's first move, which costs no time; then Black's time runs", () => {
    const afterE4 = clockAfterMove(start(), "w", 50_000) as MatchClock;
    expect(afterE4.running).toBe("b");
    expect(leftAt(afterE4, "w", 60_000)).toBe(FIVE_MIN);
    expect(leftAt(afterE4, "b", 60_000)).toBe(FIVE_MIN - 10_000);
  });

  it("charges each side only for its own thinking", () => {
    let clock = clockAfterMove(start(), "w", 0) as MatchClock; // Black's time from 0
    clock = clockAfterMove(clock, "b", 7_000) as MatchClock; // Black thought 7 s
    clock = clockAfterMove(clock, "w", 10_000) as MatchClock; // White thought 3 s
    expect(readClock(clock, 10_000).left).toEqual({ w: FIVE_MIN - 3_000, b: FIVE_MIN - 7_000 });
  });

  it("refuses a move made after the mover's time is gone and names the side that lost on time", () => {
    const clock = clockAfterMove(start(), "w", 0) as MatchClock;
    expect(flaggedAt(clock, FIVE_MIN - 1)).toBeNull();
    expect(flaggedAt(clock, FIVE_MIN)).toBe("b");
    expect(clockAfterMove(clock, "b", FIVE_MIN + 5)).toBe("flag");
  });

  it("freezes both countdowns when the game ends", () => {
    const clock = stopClock(clockAfterMove(start(), "w", 0) as MatchClock, 4_000);
    expect(clock.running).toBeNull();
    expect(readClock(clock, 100_000).left).toEqual({ w: FIVE_MIN, b: FIVE_MIN - 4_000 });
  });
});
