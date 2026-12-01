import { Chess, type Color, type Square } from "chess.js";

/** "1. e4 e5 2. Nf3" from a list of moves in standard notation. */
export function formatMoves(moves: string[]): string {
  return moves.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(" ");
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
