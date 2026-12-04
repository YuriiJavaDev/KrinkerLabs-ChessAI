import { Board } from "../src/engine/board.ts";
import { START_FEN } from "../src/engine/constants.ts";

/** A small deterministic random generator, so that tests are repeatable. */
export function seededRandom(seed: number): () => number {
  let state = seed | 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

const swapCase = (ch: string): string => (/[a-z]/.test(ch) ? ch.toUpperCase() : /[A-Z]/.test(ch) ? ch.toLowerCase() : ch);

/** The same position with colours swapped and the board turned over. Its evaluation must be identical. */
export function mirrorFen(fen: string): string {
  const [placement, side, castling, ep, half, full] = fen.split(" ");
  const rows = placement
    .split("/")
    .reverse()
    .map((row) => [...row].map(swapCase).join(""));
  const rights = castling === "-" ? "-" : [...castling].map(swapCase).sort((a, b) => "KQkq".indexOf(a) - "KQkq".indexOf(b)).join("");
  const target = ep === "-" ? "-" : ep[0] + String(9 - Number(ep[1]));
  return [rows.join("/"), side === "w" ? "b" : "w", rights, target, half, full].join(" ");
}

/** Positions reached by random legal play from the start, for checks that must hold everywhere. */
export function randomPositions(count: number, maxPlies: number, seed: number): string[] {
  const random = seededRandom(seed);
  const board = new Board();
  const out: string[] = [];
  while (out.length < count) {
    board.setFen(START_FEN);
    const plies = 4 + Math.floor(random() * maxPlies);
    for (let i = 0; i < plies; i += 1) {
      const moves = board.legalMoves();
      if (moves.length === 0) break;
      board.makeMove(moves[Math.floor(random() * moves.length)]);
    }
    if (board.legalMoves().length > 0) out.push(board.fen());
  }
  return out;
}

function canMate(board: Board, moves: number): boolean {
  for (const move of board.legalMoves()) {
    board.makeMove(move);
    const mated = mateAfter(board, moves);
    board.unmakeMove();
    if (mated) return true;
  }
  return false;
}

/** After a move of ours: does every reply of the opponent allow us to mate within the remaining moves? */
export function mateAfter(board: Board, moves: number): boolean {
  const replies = board.legalMoves();
  if (replies.length === 0) return board.inCheck();
  if (moves <= 1) return false;
  for (const reply of replies) {
    board.makeMove(reply);
    const stillMates = canMate(board, moves - 1);
    board.unmakeMove();
    if (!stillMates) return false;
  }
  return true;
}

/** Exhaustive check (no heuristics): can the side to move force checkmate within the given number of its own moves? */
export function mateWithin(board: Board, moves: number): boolean {
  return canMate(board, moves);
}
