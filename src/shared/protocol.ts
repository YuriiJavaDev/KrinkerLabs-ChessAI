import type { GameStatus } from "./status";

export type Color = "w" | "b";

/** `key` is the secret the server gave this browser for its seat in this game; without it the server hands out a free seat or lets the visitor watch. */
export type ClientMessage =
  | { type: "join"; key?: string }
  | { type: "move"; from: string; to: string; promotion?: string }
  | { type: "resign" };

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
