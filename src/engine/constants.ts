// Board layout is "0x88": square = rank * 16 + file, so (square & 0x88) is non-zero off the board.
export const WHITE = 0;
export const BLACK = 1;

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

// A piece is its type, plus 8 for Black.
export const typeOf = (piece: number): number => piece & 7;
export const colorOf = (piece: number): number => piece >> 3;
export const makePiece = (color: number, type: number): number => type | (color << 3);

// A move is packed into one integer: from | to << 7 | flag << 14.
export const FLAG_NONE = 0;
export const FLAG_DOUBLE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE_K = 3;
export const FLAG_CASTLE_Q = 4;
export const FLAG_PROMO_N = 5; // 5..8 promote to N, B, R, Q
export const FLAG_PROMO_Q = 8;

export const encodeMove = (from: number, to: number, flag = FLAG_NONE): number => from | (to << 7) | (flag << 14);
export const moveFrom = (move: number): number => move & 127;
export const moveTo = (move: number): number => (move >> 7) & 127;
export const moveFlag = (move: number): number => move >> 14;

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const KNIGHT_DELTAS = [31, 33, 14, 18, -31, -33, -14, -18];
export const KING_DELTAS = [1, -1, 16, -16, 15, 17, -15, -17];
export const BISHOP_DELTAS = [15, 17, -15, -17];
export const ROOK_DELTAS = [1, -1, 16, -16];

const FILE_NAMES = "abcdefgh";
export const squareName = (square: number): string => FILE_NAMES[square & 7] + String((square >> 4) + 1);
export const parseSquare = (name: string): number => (name.charCodeAt(1) - 49) * 16 + (name.charCodeAt(0) - 97);

export function moveToUci(move: number): string {
  if (move === 0) return ""; // 0 is "no move" (for example notation that matches no legal move)
  const flag = moveFlag(move);
  const promotion = flag >= FLAG_PROMO_N ? "nbrq"[flag - FLAG_PROMO_N] : "";
  return squareName(moveFrom(move)) + squareName(moveTo(move)) + promotion;
}

// Castling rights: 1 = White short, 2 = White long, 4 = Black short, 8 = Black long.
// Moving from or to these squares removes the rights.
export const CASTLE_MASK = new Int8Array(128).fill(15);
CASTLE_MASK[0] = 15 & ~2;
CASTLE_MASK[4] = 15 & ~3;
CASTLE_MASK[7] = 15 & ~1;
CASTLE_MASK[112] = 15 & ~8;
CASTLE_MASK[116] = 15 & ~12;
CASTLE_MASK[119] = 15 & ~4;

// Zobrist keys (two 32-bit halves), from a fixed seed so that hashes are reproducible.
let seed = 0x2545f491 | 0;
function nextRandom(): number {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
}
function keys(size: number): Int32Array {
  const table = new Int32Array(size);
  for (let i = 0; i < size; i += 1) table[i] = nextRandom();
  return table;
}
export const ZP_LO = keys(16 * 128);
export const ZP_HI = keys(16 * 128);
export const ZC_LO = keys(16);
export const ZC_HI = keys(16);
export const ZEP_LO = keys(128);
export const ZEP_HI = keys(128);
export const ZSIDE_LO = nextRandom();
export const ZSIDE_HI = nextRandom();
