import { Board } from "./board.ts";
import { FLAG_EP, FLAG_PROMO_N } from "./constants.ts";
import { evaluate } from "./eval.ts";

export const MATE = 30000;
export const MATE_BOUND = MATE - 200;
const INFINITY = 32000;
const MAX_PLY = 96;
const TT_SIZE = 1 << 20;
const TT_MASK = TT_SIZE - 1;
const BOUND_EXACT = 1;
const BOUND_LOWER = 2;
const BOUND_UPPER = 3;
const VICTIM_RANK = [0, 1, 3, 3, 5, 9, 10];
const PIECE_VALUE = [0, 100, 320, 330, 500, 900, 0];
const DELTA_MARGIN = 200;
const HISTORY_LIMIT = 400_000;
const now = (): number => performance.now();

export interface SearchLimits {
  maxDepth: number;
  timeMs: number;
}
export interface SearchResult {
  move: number;
  score: number;
  depth: number;
  nodes: number;
}
export interface RootScore {
  move: number;
  score: number;
}

/**
 * Iterative deepening with principal-variation search, a transposition table, null-move pruning,
 * late-move reductions, futility pruning, killer and history move ordering and a quiescence search.
 */
export class Searcher {
  readonly board = new Board();
  nodes = 0;
  stopped = false;
  startTime = 0;
  deadline = 0;
  rootBest = 0;
  prevBest = 0;
  readonly killers = new Int32Array(MAX_PLY * 2);
  readonly history = new Int32Array(2 * 128 * 128);
  readonly moveBuffers: Int32Array[] = Array.from({ length: MAX_PLY + 2 }, () => new Int32Array(256));
  readonly scoreBuffers: Int32Array[] = Array.from({ length: MAX_PLY + 2 }, () => new Int32Array(256));
  readonly ttHi = new Int32Array(TT_SIZE);
  readonly ttMove = new Int32Array(TT_SIZE);
  readonly ttScore = new Int16Array(TT_SIZE);
  readonly ttDepth = new Int8Array(TT_SIZE);
  readonly ttBound = new Uint8Array(TT_SIZE);

  /** Forgets everything learned in earlier games. */
  clear(): void {
    this.ttBound.fill(0);
    this.killers.fill(0);
    this.history.fill(0);
  }

  prepare(timeMs: number): void {
    this.nodes = 0;
    this.stopped = false;
    this.startTime = now();
    this.deadline = this.startTime + timeMs;
    this.killers.fill(0);
    for (let i = 0; i < this.history.length; i += 1) this.history[i] >>= 1;
  }

  /** Move ordering: hash move, captures by victim and attacker, promotions, killers, then history. */
  orderMoves(moves: Int32Array, scores: Int32Array, n: number, ttMove: number, ply: number): void {
    const sq = this.board.sq;
    const side = this.board.side;
    const killer1 = this.killers[ply * 2];
    const killer2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < n; i += 1) {
      const m = moves[i];
      const from = m & 127;
      const to = (m >> 7) & 127;
      const flag = m >> 14;
      let s: number;
      if (m === ttMove) {
        s = 2_000_000;
      } else {
        const victim = flag === FLAG_EP ? 1 : sq[to] & 7;
        if (victim !== 0) s = 1_000_000 + VICTIM_RANK[victim] * 100 - (sq[from] & 7);
        else if (flag >= FLAG_PROMO_N) s = flag === 8 ? 1_000_800 : 100;
        else if (m === killer1) s = 900_000;
        else if (m === killer2) s = 800_000;
        else s = this.history[side * 16384 + from * 128 + to];
      }
      scores[i] = s;
    }
  }

  negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    if ((this.nodes & 2047) === 0 && now() >= this.deadline) this.stopped = true;
    if (this.stopped) return 0;
    this.nodes += 1;
    const b = this.board;
    const isPv = beta - alpha > 1;
    if (ply > 0) {
      if (b.halfmove >= 100 || b.isRepetition() || b.insufficientMaterial()) return 0;
      alpha = Math.max(alpha, -MATE + ply);
      beta = Math.min(beta, MATE - ply - 1);
      if (alpha >= beta) return alpha;
    }
    if (ply >= MAX_PLY - 1) return evaluate(b);
    const inCheck = b.inCheck();
    if (inCheck) depth += 1;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);

    const slot = b.hashLo & TT_MASK;
    let ttMove = ply === 0 ? this.prevBest : 0;
    if (this.ttBound[slot] !== 0 && this.ttHi[slot] === b.hashHi) {
      ttMove = this.ttMove[slot] || ttMove;
      if (ply > 0 && !isPv && this.ttDepth[slot] >= depth) {
        let score = this.ttScore[slot];
        if (score > MATE_BOUND) score -= ply;
        else if (score < -MATE_BOUND) score += ply;
        const bound = this.ttBound[slot];
        if (bound === BOUND_EXACT || (bound === BOUND_LOWER && score >= beta) || (bound === BOUND_UPPER && score <= alpha)) return score;
      }
    }

    let staticEval = 0;
    if (!inCheck) {
      staticEval = evaluate(b);
      if (ply > 0 && !isPv && depth <= 3 && Math.abs(beta) < MATE_BOUND && staticEval - 110 * depth >= beta) return staticEval - 110 * depth;
      // Not with little material left: positions where every move loses (zugzwang) are common there.
      if (allowNull && !isPv && depth >= 3 && staticEval >= beta && b.phase > 6 && b.hasNonPawnMaterial(b.side)) {
        const reduction = 2 + (depth >= 6 ? 1 : 0) + (staticEval - beta > 200 ? 1 : 0);
        b.makeNull();
        const score = -this.negamax(depth - 1 - reduction, -beta, -beta + 1, ply + 1, false);
        b.unmakeNull();
        if (this.stopped) return 0;
        if (score >= beta) return score >= MATE_BOUND ? beta : score;
      }
    }

    const moves = this.moveBuffers[ply];
    const scores = this.scoreBuffers[ply];
    const n = b.generate(moves, false);
    this.orderMoves(moves, scores, n, ttMove, ply);
    const originalAlpha = alpha;
    let best = -INFINITY;
    let bestMove = 0;
    let legal = 0;
    for (let i = 0; i < n; i += 1) {
      let top = i;
      for (let j = i + 1; j < n; j += 1) if (scores[j] > scores[top]) top = j;
      const m = moves[top];
      moves[top] = moves[i];
      scores[top] = scores[i];
      moves[i] = m;
      const to = (m >> 7) & 127;
      const flag = m >> 14;
      const quiet = b.sq[to] === 0 && flag !== FLAG_EP && flag < FLAG_PROMO_N;
      if (!b.makeMove(m)) continue;
      legal += 1;
      const givesCheck = b.inCheck();
      if (!isPv && !inCheck && quiet && !givesCheck && depth <= 2 && legal > 1 && staticEval + 100 + 150 * depth <= alpha) {
        b.unmakeMove();
        continue;
      }
      let score: number;
      if (legal === 1) {
        score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        let reduction = 0;
        if (ply > 0 && depth >= 3 && legal > 3 && quiet && !inCheck && !givesCheck) {
          reduction = 1 + (legal > 8 ? 1 : 0) + (depth >= 7 ? 1 : 0) - (isPv ? 1 : 0);
          reduction = Math.max(0, Math.min(reduction, depth - 2));
        }
        score = -this.negamax(depth - 1 - reduction, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && reduction > 0) score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && score < beta) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      b.unmakeMove();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          if (ply === 0) this.rootBest = m;
          if (score >= beta) {
            if (quiet) this.rememberQuiet(m, depth, ply);
            break;
          }
        }
      }
    }
    if (legal === 0) return inCheck ? -MATE + ply : 0;

    let stored = best;
    if (best > MATE_BOUND) stored += ply;
    else if (best < -MATE_BOUND) stored -= ply;
    if (this.ttBound[slot] === 0 || this.ttHi[slot] !== b.hashHi || depth >= this.ttDepth[slot]) {
      this.ttHi[slot] = b.hashHi;
      this.ttMove[slot] = bestMove;
      this.ttScore[slot] = stored;
      this.ttDepth[slot] = depth;
      this.ttBound[slot] = best >= beta ? BOUND_LOWER : best > originalAlpha ? BOUND_EXACT : BOUND_UPPER;
    }
    return best;
  }

  rememberQuiet(move: number, depth: number, ply: number): void {
    if (this.killers[ply * 2] !== move) {
      this.killers[ply * 2 + 1] = this.killers[ply * 2];
      this.killers[ply * 2] = move;
    }
    const index = this.board.side * 16384 + (move & 127) * 128 + ((move >> 7) & 127);
    this.history[index] += depth * depth;
    if (this.history[index] > HISTORY_LIMIT) for (let i = 0; i < this.history.length; i += 1) this.history[i] >>= 1;
  }

  /** Searches captures (and all replies when in check) until the position is quiet. */
  quiesce(alpha: number, beta: number, ply: number): number {
    if ((this.nodes & 2047) === 0 && now() >= this.deadline) this.stopped = true;
    if (this.stopped) return 0;
    this.nodes += 1;
    const b = this.board;
    if (ply >= MAX_PLY - 1) return evaluate(b);
    const inCheck = b.inCheck();
    let best = -INFINITY;
    let standPat = 0;
    if (!inCheck) {
      standPat = evaluate(b);
      if (standPat >= beta) return standPat;
      if (standPat > alpha) alpha = standPat;
      best = standPat;
    }
    const moves = this.moveBuffers[ply];
    const scores = this.scoreBuffers[ply];
    const n = b.generate(moves, !inCheck);
    this.orderMoves(moves, scores, n, 0, ply);
    let legal = 0;
    for (let i = 0; i < n; i += 1) {
      let top = i;
      for (let j = i + 1; j < n; j += 1) if (scores[j] > scores[top]) top = j;
      const m = moves[top];
      moves[top] = moves[i];
      scores[top] = scores[i];
      moves[i] = m;
      if (!inCheck) {
        const flag = m >> 14;
        const gain = flag === FLAG_EP ? 100 : PIECE_VALUE[b.sq[(m >> 7) & 127] & 7];
        if (flag < FLAG_PROMO_N && standPat + gain + DELTA_MARGIN <= alpha) continue;
      }
      if (!b.makeMove(m)) continue;
      legal += 1;
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      b.unmakeMove();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) break;
        }
      }
    }
    if (inCheck && legal === 0) return -MATE + ply;
    return best;
  }

  search(limits: SearchLimits): SearchResult {
    const b = this.board;
    this.prepare(limits.timeMs);
    const legal = b.legalMoves();
    if (legal.length === 0) return { move: 0, score: b.inCheck() ? -MATE : 0, depth: 0, nodes: 0 };
    if (legal.length === 1) return { move: legal[0], score: 0, depth: 0, nodes: 0 };
    let bestMove = legal[0];
    let score = 0;
    let reached = 0;
    this.prevBest = 0;
    for (let depth = 1; depth <= limits.maxDepth; depth += 1) {
      let alpha = -INFINITY;
      let beta = INFINITY;
      let window = 40;
      if (depth >= 5) {
        alpha = score - window;
        beta = score + window;
      }
      let result = 0;
      let finished = false;
      for (;;) {
        this.rootBest = 0;
        result = this.negamax(depth, alpha, beta, 0, false);
        if (this.stopped) break;
        if (result <= alpha && alpha > -INFINITY) alpha = Math.max(-INFINITY, alpha - window * 3);
        else if (result >= beta && beta < INFINITY) beta = Math.min(INFINITY, beta + window * 3);
        else {
          finished = true;
          break;
        }
        window *= 3;
      }
      if (this.rootBest !== 0) bestMove = this.rootBest;
      if (finished) {
        score = result;
        reached = depth;
        this.prevBest = bestMove;
      }
      if (this.stopped) break;
      if (Math.abs(score) >= MATE_BOUND) break;
      if (now() - this.startTime > limits.timeMs * 0.5) break;
    }
    return { move: bestMove, score, depth: reached, nodes: this.nodes };
  }

  /** A score for every legal move at a fixed depth, for the weaker levels that choose among near-equal moves. */
  rootScores(depth: number): RootScore[] {
    const b = this.board;
    this.prepare(Number.POSITIVE_INFINITY);
    const buffer = new Int32Array(256);
    const n = b.generate(buffer, false);
    const out: RootScore[] = [];
    for (let i = 0; i < n; i += 1) {
      if (!b.makeMove(buffer[i])) continue;
      out.push({ move: buffer[i], score: -this.negamax(depth - 1, -INFINITY, INFINITY, 1, true) });
      b.unmakeMove();
    }
    return out;
  }
}
