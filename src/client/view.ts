import { Chess, type Color, type Square } from "chess.js";

export interface MoveRow {
  number: number;
  white: string;
  black: string;
}

/** The last rows of the score sheet: move number, White's move, Black's move (empty if not played yet). */
export function lastRows(moves: string[], count: number): MoveRow[] {
  const rows: MoveRow[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ number: i / 2 + 1, white: moves[i], black: moves[i + 1] ?? "" });
  }
  return rows.slice(-count);
}

export function kingSquare(game: Chess, color: Color): Square | null {
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === "k" && cell.color === color) return cell.square;
    }
  }
  return null;
}

/** The game record (PGN) rebuilt from the list of moves. */
export function pgnOf(moves: string[]): string {
  const game = new Chess();
  for (const san of moves) game.move(san);
  return game.pgn();
}
