import { Chess } from "chess.js";

/** How a game's moves are kept: the list of moves in standard notation. Records of earlier versions kept a PGN instead. */
export interface StoredMoves {
  moves?: string[];
  pgn?: string;
}

/**
 * The game rebuilt from its record. The moves are replayed one by one. An old PGN record is read when it can be:
 * chess.js cannot read back its own PGN of a game without moves ("[Event ..." is taken for a move), and such a game
 * simply has no moves. A record that cannot be read at all gives the starting position instead of a game
 * that could never be opened again.
 */
export function restoreGame(saved: StoredMoves): Chess {
  const game = new Chess();
  try {
    if (saved.moves) for (const san of saved.moves) game.move(san);
    else if (saved.pgn && /\d+\.\s*\S/.test(saved.pgn.replace(/\[[^\]]*\]/g, ""))) game.loadPgn(saved.pgn);
    return game;
  } catch {
    return new Chess();
  }
}
