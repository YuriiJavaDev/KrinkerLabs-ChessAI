import type { Chess, Move } from "chess.js";

/** A small built-in chess engine: alpha-beta search over chess.js moves. Weaker than Stockfish, but always available. */

const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100_000;
const CENTRE_WEIGHT = 5;

export interface ChosenMove {
  from: string;
  to: string;
  promotion?: string;
}

/** Material plus a small bonus for pieces near the centre, from White's point of view. */
function evaluate(game: Chess): number {
  let score = 0;
  for (const row of game.board()) {
    for (const cell of row) {
      if (!cell) continue;
      const file = cell.square.charCodeAt(0) - 97;
      const rank = Number(cell.square[1]) - 1;
      const centre = cell.type === "k" ? 0 : 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
      score += (cell.color === "w" ? 1 : -1) * (VALUE[cell.type] + centre * CENTRE_WEIGHT);
    }
  }
  return score;
}

/** Captures and promotions first, so the search cuts off earlier. */
function ordered(moves: Move[]): Move[] {
  const weight = (m: Move): number => (m.captured ? VALUE[m.captured] * 10 - VALUE[m.piece] : 0) + (m.promotion ? 800 : 0);
  return [...moves].sort((a, b) => weight(b) - weight(a));
}

function play(game: Chess, move: Move): void {
  game.move({ from: move.from, to: move.to, promotion: move.promotion });
}

/** Score for the side to move; a mate found sooner scores higher. */
function search(game: Chess, depth: number, alpha: number, beta: number): number {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return game.isCheck() ? -MATE - depth : 0;
  if (depth === 0) return (game.turn() === "w" ? 1 : -1) * evaluate(game);
  let best = -Infinity;
  for (const move of ordered(moves)) {
    play(game, move);
    const score = -search(game, depth - 1, -beta, -alpha);
    game.undo();
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

/** The best move found at the given depth; equal moves are picked at random. Returns null when there are none. */
export function chooseMove(game: Chess, depth: number, random: () => number = Math.random): ChosenMove | null {
  let bestScore = -Infinity;
  let best: Move[] = [];
  for (const move of ordered(game.moves({ verbose: true }))) {
    play(game, move);
    const score = -search(game, depth - 1, -Infinity, Infinity);
    game.undo();
    if (score > bestScore) {
      bestScore = score;
      best = [move];
    } else if (score === bestScore) {
      best.push(move);
    }
  }
  if (best.length === 0) return null;
  const pick = best[Math.floor(random() * best.length)];
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}
