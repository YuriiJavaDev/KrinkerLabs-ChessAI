import type { Color } from "../shared/protocol";

const SIDES: readonly Color[] = ["w", "b"];

/** Two countdowns of which only one runs at a time. Time is passed in, so the logic is testable. */
export class GameClock {
  private left: Record<Color, number>;
  private running: Color | null = null;
  private since = 0;

  constructor(budgetMs: number) {
    this.left = { w: budgetMs, b: budgetMs };
  }

  get active(): Color | null {
    return this.running;
  }

  start(side: Color, now: number): void {
    if (this.running !== null) return;
    this.running = side;
    this.since = now;
  }

  switchTo(side: Color, now: number): void {
    if (this.running === side) return;
    this.stop(now);
    this.start(side, now);
  }

  stop(now: number): void {
    if (this.running === null) return;
    this.left[this.running] = this.remaining(this.running, now);
    this.running = null;
  }

  remaining(side: Color, now: number): number {
    const spent = this.running === side ? now - this.since : 0;
    return Math.max(0, this.left[side] - spent);
  }

  /** Takes over the time of an online game as the server sent it: the server keeps the real clock, the page only counts down between its messages. */
  set(left: Record<Color, number>, running: Color | null, now: number): void {
    this.left = { ...left };
    this.running = running;
    this.since = now;
  }

  /** The side whose time has run out, if any. */
  flagged(now: number): Color | null {
    return SIDES.find((side) => this.remaining(side, now) === 0) ?? null;
  }
}

/** Minutes and seconds, rounded up so that the display reaches 0:00 exactly when the time is gone. */
export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
