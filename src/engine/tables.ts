import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK } from "./constants.ts";

/** How much each piece type counts towards the game phase (24 = full middlegame). */
export const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0, 0];

const BASE_MG = [0, 100, 320, 330, 500, 900, 0];
const BASE_EG = [0, 115, 300, 320, 540, 960, 0];

/** Material plus piece-square value, indexed by piece * 128 + square. White is positive, Black negative. */
export const PST_MG = new Int16Array(16 * 128);
export const PST_EG = new Int16Array(16 * 128);

/** 0 on the edge, 3 in the middle of the board. */
const centre = (file: number, rank: number): number => 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));

/** Positional value of a White piece on a square, as [middlegame, endgame]. */
function positional(type: number, file: number, rank: number): [number, number] {
  const c = centre(file, rank);
  switch (type) {
    case PAWN: {
      const advanceMg = [0, 0, 4, 10, 18, 30, 50, 0][rank];
      const advanceEg = [0, 0, 6, 14, 28, 52, 90, 0][rank];
      const fileBonus = rank >= 2 && rank <= 5 ? [-6, 0, 4, 12, 12, 4, 0, -6][file] : 0;
      return [advanceMg + fileBonus, advanceEg];
    }
    case KNIGHT:
      return [Math.round(16 * c - 38) - (rank === 0 ? 8 : 0), Math.round(10 * c - 30)];
    case BISHOP:
      return [Math.round(7 * c - 16) - (rank === 0 ? 6 : 0), Math.round(5 * c - 14)];
    case ROOK:
      return [[-3, -1, 2, 4, 4, 2, -1, -3][file], 0];
    case QUEEN:
      return [Math.round(3 * c - 5), Math.round(5 * c - 10)];
    case KING:
    default:
      return [rank === 0 ? [10, 24, 8, -8, -6, 6, 28, 14][file] : -(30 + 12 * (rank - 1)), Math.round(14 * c - 22)];
  }
}

for (let type = PAWN; type <= KING; type += 1) {
  for (let rank = 0; rank < 8; rank += 1) {
    for (let file = 0; file < 8; file += 1) {
      const square = rank * 16 + file;
      const [mg, eg] = positional(type, file, rank);
      PST_MG[type * 128 + square] = BASE_MG[type] + mg;
      PST_EG[type * 128 + square] = BASE_EG[type] + eg;
      // The same value seen from the other side: mirrored rank, opposite sign.
      PST_MG[(type + 8) * 128 + (square ^ 0x70)] = -(BASE_MG[type] + mg);
      PST_EG[(type + 8) * 128 + (square ^ 0x70)] = -(BASE_EG[type] + eg);
    }
  }
}
