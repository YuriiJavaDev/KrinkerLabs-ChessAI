import { Board } from "./board.ts";
import {
  FLAG_CASTLE_K, FLAG_CASTLE_Q, FLAG_PROMO_N, PAWN, START_FEN, moveFlag, moveFrom, moveTo, moveToUci, parseSquare,
} from "./constants.ts";
import { BOOK_LINES } from "./book-lines.ts";

/** The move written in standard notation ("Nf3", "exd5", "O-O", "e8=Q") as a packed move, or 0 if it is not legal here. */
export function parseSan(board: Board, san: string): number {
  const text = san.replace(/[+#!?]/g, "");
  const legal = board.legalMoves();
  if (text === "O-O") return legal.find((m) => moveFlag(m) === FLAG_CASTLE_K) ?? 0;
  if (text === "O-O-O") return legal.find((m) => moveFlag(m) === FLAG_CASTLE_Q) ?? 0;
  const match = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQ]))?$/.exec(text);
  if (!match) return 0;
  const type = match[1] ? "PNBRQK".indexOf(match[1]) + 1 : PAWN;
  const fromFile = match[2] ? match[2].charCodeAt(0) - 97 : -1;
  const fromRank = match[3] ? Number(match[3]) - 1 : -1;
  const target = parseSquare(match[4]);
  const promotion = match[5];
  return (
    legal.find((m) => {
      const from = moveFrom(m);
      if ((board.sq[from] & 7) !== type || moveTo(m) !== target) return false;
      if (fromFile >= 0 && (from & 7) !== fromFile) return false;
      if (fromRank >= 0 && from >> 4 !== fromRank) return false;
      const flag = moveFlag(m);
      return promotion ? flag >= FLAG_PROMO_N && "NBRQ"[flag - FLAG_PROMO_N] === promotion : flag < FLAG_PROMO_N;
    }) ?? 0
  );
}

/** Opening moves ("e2e4" form) known for a position, with how often each is played. */
export type BookPositions = Record<string, Record<string, number>>;

export const positionKey = (board: Board): string => `${board.hashLo},${board.hashHi}`;

/** Moves from known opening lines, keyed by position, with how many lines use each move. */
export class OpeningBook {
  readonly entries = new Map<string, Map<string, number>>();
  /** Lines that contain a move that is not legal; the rest of such a line is ignored. */
  readonly errors: string[] = [];

  constructor(lines: readonly string[] = BOOK_LINES) {
    const board = new Board();
    for (const line of lines) {
      board.setFen(START_FEN);
      for (const token of line.split(/\s+/)) {
        const move = parseSan(board, token);
        if (move === 0) {
          this.errors.push(`${token} in "${line}"`);
          break;
        }
        this.add(positionKey(board), moveToUci(move), 1);
        board.makeMove(move);
      }
    }
  }

  add(key: string, uci: string, count: number): void {
    const moves = this.entries.get(key) ?? new Map<string, number>();
    moves.set(uci, (moves.get(uci) ?? 0) + count);
    this.entries.set(key, moves);
  }

  /** Adds moves from a book file made by tools/build-book.ts from real games. */
  merge(positions: BookPositions): void {
    for (const [key, moves] of Object.entries(positions)) {
      for (const [uci, count] of Object.entries(moves)) this.add(key, uci, count);
    }
  }

  /** A book move for the current position, chosen at random in proportion to how often it is played; "" if none. */
  pick(board: Board, random: () => number): string {
    const moves = this.entries.get(positionKey(board));
    if (!moves) return "";
    let total = 0;
    for (const count of moves.values()) total += count;
    let r = random() * total;
    for (const [uci, count] of moves) {
      r -= count;
      if (r < 0) return uci;
    }
    return "";
  }
}
