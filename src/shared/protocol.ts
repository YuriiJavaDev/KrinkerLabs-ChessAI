import type { GameStatus } from "./status";

export type Color = "w" | "b";

/**
 * `key` is the secret the server gave this browser for its seat in this game; without it the server hands out a free seat or lets the visitor watch.
 * `time` (seconds per player, 0 without a clock) is taken from whoever opens a new game; `name` is the name the player shows to the opponent.
 * `flag` asks the server to check whether the running side's time is gone.
 */
export type ClientMessage =
  | { type: "join"; key?: string; time?: number; name?: string }
  | { type: "move"; from: string; to: string; promotion?: string }
  | { type: "resign" }
  | { type: "name"; name: string | null }
  | { type: "flag" };

/** Each side's time left in milliseconds when the message was sent, and whose countdown is running. */
export interface ClockState {
  left: Record<Color, number>;
  running: Color | null;
}

export interface GameState {
  type: "state";
  fen: string;
  history: string[];
  turn: Color;
  seat: Color | null;
  ready: boolean;
  status: GameStatus;
  last: { from: string; to: string } | null;
  /** The colour that resigned, or null. A resigned game is over even though the position is not. */
  resigned: Color | null;
  /** The colour whose time ran out, or null. */
  flagged: Color | null;
  /** The game's clock, or null for a game without one. */
  clock: ClockState | null;
  /** The names the players chose, or null for an unnamed player. */
  names: Record<Color, string | null>;
  /** Which players have the game open right now. */
  present: Record<Color, boolean>;
}

/** Sent once to the browser that has just taken a seat: it keeps the key and shows it when it comes back. */
export interface SeatKey {
  type: "seat";
  key: string;
}

export type ErrorCode = "bad_message" | "not_your_turn" | "illegal_move" | "too_fast" | "room_full" | "game_over";

export type ServerMessage = GameState | SeatKey | { type: "error"; code: ErrorCode };
