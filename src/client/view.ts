import { Chess, type Color, type Square } from "chess.js";

export interface MoveRow {
  number: number;
  white: string;
  black: string;
}

/** The score sheet: move number, White's move, Black's move (empty if not played yet). */
export function scoreRows(moves: string[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ number: i / 2 + 1, white: moves[i], black: moves[i + 1] ?? "" });
  }
  return rows;
}

export function kingSquare(game: Chess, color: Color): Square | null {
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === color) return cell.square;
    }
  }
  return null;
}

export type GameResult = "1-0" | "0-1" | "*";

/** The PGN result of a game won without mate (resignation or time): 1-0 when White wins, 0-1 when Black wins, * when nobody has. */
export function resultOf(winner: Color | null): GameResult {
  if (winner === "w") return "1-0";
  return winner === "b" ? "0-1" : "*";
}

/** The game record (PGN) rebuilt from the list of moves. A game won off the board carries its result in the Result tag and at the end of the moves. */
export function pgnOf(moves: string[], result: GameResult = "*"): string {
  const game = new Chess();
  for (const san of moves) game.move(san);
  if (result !== "*") game.setHeader("Result", result);
  return game.pgn();
}
