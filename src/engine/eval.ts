import type { Board } from "./board.ts";
import { BISHOP, BISHOP_DELTAS, KING_DELTAS, KNIGHT, KNIGHT_DELTAS, KING, PAWN, QUEEN, ROOK, ROOK_DELTAS } from "./constants.ts";

// Hand-written evaluation: material and piece-square sums come from the board (kept incrementally),
// the rest is pawn structure, piece activity, king safety and an endgame mop-up. The score is blended
// between a middlegame and an endgame value by how much material is left.

const PASSED_MG = [0, 0, 5, 10, 20, 35, 60, 0];
const PASSED_EG = [0, 0, 10, 20, 40, 70, 120, 0];
const MOBILITY_BASE = [0, 0, 4, 5, 6, 9, 0];
const MOBILITY_MG = [0, 0, 4, 4, 2, 1, 0];
const MOBILITY_EG = [0, 0, 4, 5, 4, 2, 0];
const TEMPO = 10;

const whiteCount = new Int8Array(8);
const blackCount = new Int8Array(8);
const whiteMax = new Int8Array(8);
const blackMax = new Int8Array(8);
const whiteMin = new Int8Array(8);
const blackMin = new Int8Array(8);

/** Number of squares a piece can move to or capture on, ignoring pins. */
function mobility(sq: Int8Array, square: number, type: number, white: boolean): number {
  let count = 0;
  if (type === KNIGHT) {
    for (let k = 0; k < 8; k += 1) {
      const t = square + KNIGHT_DELTAS[k];
      if (t & 0x88) continue;
      const p = sq[t];
      if (p === 0 || p < 8 !== white) count += 1;
    }
    return count;
  }
  const deltas = type === BISHOP ? BISHOP_DELTAS : type === ROOK ? ROOK_DELTAS : KING_DELTAS;
  const n = type === QUEEN ? 8 : 4;
  for (let k = 0; k < n; k += 1) {
    const d = deltas[k];
    let t = square + d;
    while (!(t & 0x88)) {
      const p = sq[t];
      if (p === 0) {
        count += 1;
      } else {
        if (p < 8 !== white) count += 1;
        break;
      }
      t += d;
    }
  }
  return count;
}

/** Pawns in front of a castled king, worth less when the opponent has no queen. Middlegame only. */
function kingSafety(b: Board, white: boolean): number {
  const king = b.kingSq[white ? 0 : 1];
  const rank = king >> 4;
  if (white ? rank > 1 : rank < 6) return -20;
  const pawn = white ? PAWN : PAWN + 8;
  const dir = white ? 16 : -16;
  const file = king & 7;
  let shield = 0;
  for (let dx = -1; dx <= 1; dx += 1) {
    if (file + dx < 0 || file + dx > 7) continue;
    if (b.sq[king + dir + dx] === pawn) shield += 10;
    else if (b.sq[king + 2 * dir + dx] === pawn) shield += 5;
  }
  return b.count[white ? QUEEN + 8 : QUEEN] > 0 ? shield : shield >> 1;
}

/** Driving a lone king to the edge and bringing the own king close, so that simple mates can be found. */
function mopUp(b: Board, winner: number): number {
  const win = b.kingSq[winner];
  const lose = b.kingSq[winner ^ 1];
  const edge = Math.max(Math.abs((lose & 7) - 3.5), Math.abs((lose >> 4) - 3.5));
  const distance = Math.max(Math.abs((win & 7) - (lose & 7)), Math.abs((win >> 4) - (lose >> 4)));
  return Math.round(20 * edge + 10 * (7 - distance));
}

/** Static evaluation in centipawns from the point of view of the side to move. */
export function evaluate(b: Board): number {
  const sq = b.sq;
  whiteCount.fill(0);
  blackCount.fill(0);
  whiteMax.fill(-1);
  blackMax.fill(-1);
  whiteMin.fill(8);
  blackMin.fill(8);
  for (let s = 0; s < 120; s += 1) {
    if (s & 0x88) continue;
    const p = sq[s];
    if (p === PAWN) {
      const f = s & 7;
      const r = s >> 4;
      whiteCount[f] += 1;
      if (r > whiteMax[f]) whiteMax[f] = r;
      if (r < whiteMin[f]) whiteMin[f] = r;
    } else if (p === PAWN + 8) {
      const f = s & 7;
      const r = s >> 4;
      blackCount[f] += 1;
      if (r > blackMax[f]) blackMax[f] = r;
      if (r < blackMin[f]) blackMin[f] = r;
    }
  }

  let mg = b.mg;
  let eg = b.eg;
  for (let s = 0; s < 120; s += 1) {
    if (s & 0x88) continue;
    const p = sq[s];
    if (p === 0) continue;
    const type = p & 7;
    if (type === KING) continue;
    const white = p < 8;
    const f = s & 7;
    const r = s >> 4;
    let dmg = 0;
    let deg = 0;
    if (type === PAWN) {
      const mine = white ? whiteCount : blackCount;
      let passed = true;
      for (let x = Math.max(0, f - 1); x <= Math.min(7, f + 1); x += 1) {
        if (white ? blackMax[x] > r : whiteMin[x] < r) {
          passed = false;
          break;
        }
      }
      if (passed) {
        const relative = white ? r : 7 - r;
        dmg += PASSED_MG[relative];
        deg += PASSED_EG[relative];
      }
      if ((f > 0 ? mine[f - 1] : 0) + (f < 7 ? mine[f + 1] : 0) === 0) {
        dmg -= 12;
        deg -= 16;
      }
      if (mine[f] > 1 && r === (white ? whiteMin[f] : blackMax[f])) {
        dmg -= 10 * (mine[f] - 1);
        deg -= 20 * (mine[f] - 1);
      }
    } else {
      const m = mobility(sq, s, type, white) - MOBILITY_BASE[type];
      dmg += m * MOBILITY_MG[type];
      deg += m * MOBILITY_EG[type];
      if (type === ROOK) {
        const own = white ? whiteCount[f] : blackCount[f];
        const enemy = white ? blackCount[f] : whiteCount[f];
        if (own === 0) {
          dmg += enemy === 0 ? 18 : 10;
          deg += enemy === 0 ? 10 : 8;
        }
        if (white ? r === 6 : r === 1) {
          dmg += 12;
          deg += 18;
        }
      }
    }
    if (white) {
      mg += dmg;
      eg += deg;
    } else {
      mg -= dmg;
      eg -= deg;
    }
  }

  if (b.count[BISHOP] >= 2) {
    mg += 28;
    eg += 45;
  }
  if (b.count[BISHOP + 8] >= 2) {
    mg -= 28;
    eg -= 45;
  }
  mg += kingSafety(b, true) - kingSafety(b, false);

  let white = 0;
  let black = 0;
  for (let t = PAWN; t <= QUEEN; t += 1) {
    white += b.count[t];
    black += b.count[t + 8];
  }
  if (black === 0 && white > 0) eg += mopUp(b, 0);
  else if (white === 0 && black > 0) eg -= mopUp(b, 1);

  const phase = Math.min(b.phase, 24);
  const score = ((mg * phase + eg * (24 - phase)) / 24) | 0;
  return (b.side === 0 ? score : -score) + TEMPO;
}
