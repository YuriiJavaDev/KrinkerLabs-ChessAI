import type { GameStatus } from "./status";

export type Color = "w" | "b";

export type ClientMessage =
  | { type: "join"; playerId: string }
  | { type: "move"; from: string; to: string; promotion?: string };

export interface GameState {
  type: "state";
  fen: string;
  history: string[];
  turn: Color;
  seat: Color | null;
  ready: boolean;
  status: GameStatus;
  last: { from: string; to: string } | null;
}

export type ServerMessage = GameState | { type: "error"; code: "bad_message" | "not_your_turn" | "illegal_move" };
