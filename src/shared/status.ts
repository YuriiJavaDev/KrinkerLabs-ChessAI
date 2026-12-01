import type { Chess } from "chess.js";

export type GameStatus = "playing" | "check" | "checkmate" | "draw";

/** Draw covers stalemate, fifty moves, threefold repetition and insufficient material. */
export function statusOf(game: Chess): GameStatus {
  if (game.isCheckmate()) return "checkmate";
  if (game.isDraw()) return "draw";
  return game.isCheck() ? "check" : "playing";
}
