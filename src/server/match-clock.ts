import type { Color } from "../shared/protocol";

/** The time controls a game can be started with, in seconds per player; 0 is a game without a clock. Same choices as the menu. */
export const TIME_CONTROLS = [0, 180, 300, 600] as const;

/**
 * The clock of an online game, kept by the server so that neither browser can stop or wind it.
 * `left` is each side's time when its countdown last stopped; `since` is when the running side's countdown started.
 */
export interface MatchClock {
  left: Record<Color, number>;
  running: Color | null;
  since: number;
}

export interface ClockReading {
  left: Record<Color, number>;
  running: Color | null;
}

const other = (side: Color): Color => (side === "w" ? "b" : "w");

export function newMatchClock(seconds: number): MatchClock | null {
  if (seconds <= 0) return null;
  return { left: { w: seconds * 1000, b: seconds * 1000 }, running: null, since: 0 };
}

export function leftAt(clock: MatchClock, side: Color, now: number): number {
  const spent = clock.running === side ? now - clock.since : 0;
  return Math.max(0, clock.left[side] - spent);
}

export function readClock(clock: MatchClock, now: number): ClockReading {
  return { left: { w: leftAt(clock, "w", now), b: leftAt(clock, "b", now) }, running: clock.running };
}

/**
 * The clock after `mover` has moved: their countdown stops and the opponent's starts. The clock starts with
 * the first move, so White's first move costs no time. A move made after the mover's time is gone gives "flag".
 */
export function clockAfterMove(clock: MatchClock, mover: Color, now: number): MatchClock | "flag" {
  if (clock.running === mover && leftAt(clock, mover, now) === 0) return "flag";
  const left = { ...clock.left };
  if (clock.running === mover) left[mover] = leftAt(clock, mover, now);
  return { left, running: other(mover), since: now };
}

/** Freezes both countdowns, for example when the game ends. */
export function stopClock(clock: MatchClock, now: number): MatchClock {
  return { left: readClock(clock, now).left, running: null, since: now };
}

/** The side whose time has run out, if any. */
export function flaggedAt(clock: MatchClock, now: number): Color | null {
  const side = clock.running;
  return side && leftAt(clock, side, now) === 0 ? side : null;
}
