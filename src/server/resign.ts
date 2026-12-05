import type { Color, ErrorCode } from "../shared/protocol";

export interface ResignContext {
  seat: Color | null;
  ready: boolean;
  over: boolean;
  resigned: Color | null;
}

/** Who resigns, or why the request is refused: only a seated player, while both players are in and the game is still going. */
export function resignationOf({ seat, ready, over, resigned }: ResignContext): Color | ErrorCode {
  if (!seat || !ready) return "not_your_turn";
  if (over || resigned) return "game_over";
  return seat;
}
