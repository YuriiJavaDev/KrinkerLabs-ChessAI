import { OpeningBook } from "./book.ts";
import { START_FEN, moveToUci } from "./constants.ts";
import { MATE_BOUND, Searcher } from "./search.ts";

export type LevelName = "easy" | "medium" | "strong" | "max";

export interface LevelSettings {
  maxDepth: number;
  /** Time per move for the full search; 0 for the weaker levels, which search a fixed depth instead. */
  timeMs: number;
  /** Weaker levels pick at random among moves within this many centipawns of the best one. */
  margin: number;
}

export const LEVELS: Record<LevelName, LevelSettings> = {
  easy: { maxDepth: 2, timeMs: 0, margin: 140 },
  medium: { maxDepth: 4, timeMs: 0, margin: 45 },
  strong: { maxDepth: 14, timeMs: 1000, margin: 0 },
  max: { maxDepth: 40, timeMs: 3000, margin: 0 },
};

/** The computer player: opening book, then search. It is rebuilt from the list of moves on every request. */
export class Engine {
  readonly searcher = new Searcher();
  readonly book = new OpeningBook();
  random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /** The reply for the position reached by the given moves from the starting position, as "e2e4" or "e7e8q". */
  bestMove(moves: readonly string[], levelName: LevelName): string {
    const level = LEVELS[levelName];
    const board = this.searcher.board;
    board.setFen(START_FEN);
    for (const uci of moves) {
      if (!board.playUci(uci)) throw new Error(`Illegal move in the game record: ${uci}`);
    }
    if (moves.length <= 1) this.searcher.clear();

    const booked = this.book.pick(board, this.random);
    if (booked && board.legalMoves().some((m) => moveToUci(m) === booked)) return booked;

    if (level.margin > 0) {
      const scored = this.searcher.rootScores(level.maxDepth);
      if (scored.length === 0) throw new Error("No legal moves");
      const best = Math.max(...scored.map((s) => s.score));
      const pool = best >= MATE_BOUND ? scored.filter((s) => s.score === best) : scored.filter((s) => s.score >= best - level.margin);
      return moveToUci(pool[Math.floor(this.random() * pool.length)].move);
    }
    const result = this.searcher.search({ maxDepth: level.maxDepth, timeMs: level.timeMs });
    if (result.move === 0) throw new Error("No legal moves");
    return moveToUci(result.move);
  }
}
