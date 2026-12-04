import {
  BISHOP, BISHOP_DELTAS, BLACK, CASTLE_MASK, FLAG_CASTLE_K, FLAG_CASTLE_Q, FLAG_DOUBLE, FLAG_EP, FLAG_PROMO_N, FLAG_PROMO_Q,
  KING, KING_DELTAS, KNIGHT, KNIGHT_DELTAS, PAWN, QUEEN, ROOK, ROOK_DELTAS, WHITE,
  ZC_HI, ZC_LO, ZEP_HI, ZEP_LO, ZP_HI, ZP_LO, ZSIDE_HI, ZSIDE_LO,
  encodeMove, moveFlag, moveFrom, moveTo, parseSquare, squareName,
} from "./constants.ts";
import { PHASE_WEIGHT, PST_EG, PST_MG } from "./tables.ts";

const MAX_STACK = 2048;
const PIECE_CHARS = [" ", "P", "N", "B", "R", "Q", "K", " ", " ", "p", "n", "b", "r", "q", "k"];

/** Position, make and unmake of moves, and move generation. Material and piece-square sums are kept up to date incrementally. */
export class Board {
  readonly sq = new Int8Array(128);
  readonly count = new Int8Array(16);
  side = WHITE;
  castling = 0;
  ep = -1;
  halfmove = 0;
  fullmove = 1;
  readonly kingSq = [4, 116];
  hashLo = 0;
  hashHi = 0;
  mg = 0;
  eg = 0;
  phase = 0;
  sp = 0;
  readonly uMove = new Int32Array(MAX_STACK);
  readonly uCaptured = new Int8Array(MAX_STACK);
  readonly uCastling = new Int8Array(MAX_STACK);
  readonly uEp = new Int16Array(MAX_STACK);
  readonly uHalf = new Int16Array(MAX_STACK);
  readonly uHashLo = new Int32Array(MAX_STACK);
  readonly uHashHi = new Int32Array(MAX_STACK);

  setFen(fen: string): void {
    const parts = fen.trim().split(/\s+/);
    this.sq.fill(0);
    this.count.fill(0);
    this.hashLo = 0;
    this.hashHi = 0;
    this.mg = 0;
    this.eg = 0;
    this.phase = 0;
    this.sp = 0;
    const rows = parts[0].split("/");
    for (let rank = 0; rank < 8; rank += 1) {
      let file = 0;
      for (const ch of rows[7 - rank]) {
        if (ch >= "1" && ch <= "8") {
          file += Number(ch);
          continue;
        }
        const piece = PIECE_CHARS.indexOf(ch);
        const square = rank * 16 + file;
        this.put(piece, square);
        if ((piece & 7) === KING) this.kingSq[piece >> 3] = square;
        file += 1;
      }
    }
    this.side = parts[1] === "b" ? BLACK : WHITE;
    const rights = parts[2] ?? "-";
    this.castling = (rights.includes("K") ? 1 : 0) | (rights.includes("Q") ? 2 : 0) | (rights.includes("k") ? 4 : 0) | (rights.includes("q") ? 8 : 0);
    this.ep = parts[3] && parts[3] !== "-" ? parseSquare(parts[3]) : -1;
    this.halfmove = Number(parts[4] ?? 0);
    this.fullmove = Number(parts[5] ?? 1);
    this.hashLo ^= ZC_LO[this.castling];
    this.hashHi ^= ZC_HI[this.castling];
    if (this.ep >= 0) {
      this.hashLo ^= ZEP_LO[this.ep];
      this.hashHi ^= ZEP_HI[this.ep];
    }
    if (this.side === BLACK) {
      this.hashLo ^= ZSIDE_LO;
      this.hashHi ^= ZSIDE_HI;
    }
  }

  fen(): string {
    let out = "";
    for (let rank = 7; rank >= 0; rank -= 1) {
      let empty = 0;
      for (let file = 0; file < 8; file += 1) {
        const piece = this.sq[rank * 16 + file];
        if (piece === 0) {
          empty += 1;
          continue;
        }
        if (empty) out += String(empty);
        empty = 0;
        out += PIECE_CHARS[piece];
      }
      if (empty) out += String(empty);
      if (rank > 0) out += "/";
    }
    const rights = (this.castling & 1 ? "K" : "") + (this.castling & 2 ? "Q" : "") + (this.castling & 4 ? "k" : "") + (this.castling & 8 ? "q" : "");
    return `${out} ${this.side === WHITE ? "w" : "b"} ${rights || "-"} ${this.ep >= 0 ? squareName(this.ep) : "-"} ${this.halfmove} ${this.fullmove}`;
  }

  put(piece: number, square: number): void {
    this.sq[square] = piece;
    const i = piece * 128 + square;
    this.hashLo ^= ZP_LO[i];
    this.hashHi ^= ZP_HI[i];
    this.mg += PST_MG[i];
    this.eg += PST_EG[i];
    this.phase += PHASE_WEIGHT[piece & 7];
    this.count[piece] += 1;
  }

  take(square: number): number {
    const piece = this.sq[square];
    const i = piece * 128 + square;
    this.sq[square] = 0;
    this.hashLo ^= ZP_LO[i];
    this.hashHi ^= ZP_HI[i];
    this.mg -= PST_MG[i];
    this.eg -= PST_EG[i];
    this.phase -= PHASE_WEIGHT[piece & 7];
    this.count[piece] -= 1;
    return piece;
  }

  isAttacked(square: number, by: number): boolean {
    const sq = this.sq;
    if (by === WHITE) {
      let t = square - 15;
      if (!(t & 0x88) && sq[t] === PAWN) return true;
      t = square - 17;
      if (!(t & 0x88) && sq[t] === PAWN) return true;
    } else {
      let t = square + 15;
      if (!(t & 0x88) && sq[t] === PAWN + 8) return true;
      t = square + 17;
      if (!(t & 0x88) && sq[t] === PAWN + 8) return true;
    }
    const base = by << 3;
    const knight = base | KNIGHT;
    const king = base | KING;
    for (let k = 0; k < 8; k += 1) {
      const t = square + KNIGHT_DELTAS[k];
      if (!(t & 0x88) && sq[t] === knight) return true;
      const u = square + KING_DELTAS[k];
      if (!(u & 0x88) && sq[u] === king) return true;
    }
    const bishop = base | BISHOP;
    const rook = base | ROOK;
    const queen = base | QUEEN;
    for (let k = 0; k < 4; k += 1) {
      let d = BISHOP_DELTAS[k];
      let t = square + d;
      while (!(t & 0x88)) {
        const p = sq[t];
        if (p !== 0) {
          if (p === bishop || p === queen) return true;
          break;
        }
        t += d;
      }
      d = ROOK_DELTAS[k];
      t = square + d;
      while (!(t & 0x88)) {
        const p = sq[t];
        if (p !== 0) {
          if (p === rook || p === queen) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.isAttacked(this.kingSq[this.side], this.side ^ 1);
  }

  /** Pseudo-legal moves: they may leave the own king in check, which makeMove detects. */
  generate(moves: Int32Array, capturesOnly: boolean): number {
    const sq = this.sq;
    const us = this.side;
    let n = 0;
    for (let s = 0; s < 120; s += 1) {
      if (s & 0x88) continue;
      const p = sq[s];
      if (p === 0 || p >> 3 !== us) continue;
      const type = p & 7;
      if (type === PAWN) {
        const dir = us === WHITE ? 16 : -16;
        const rank = s >> 4;
        const promoting = rank === (us === WHITE ? 6 : 1);
        const one = s + dir;
        if (sq[one] === 0) {
          if (promoting) {
            for (let f = FLAG_PROMO_Q; f >= FLAG_PROMO_N; f -= 1) moves[n++] = encodeMove(s, one, f);
          } else if (!capturesOnly) {
            moves[n++] = encodeMove(s, one);
            if (rank === (us === WHITE ? 1 : 6) && sq[one + dir] === 0) moves[n++] = encodeMove(s, one + dir, FLAG_DOUBLE);
          }
        }
        for (let k = -1; k <= 1; k += 2) {
          const t = one + k;
          if (t & 0x88) continue;
          const target = sq[t];
          if (target !== 0) {
            if (target >> 3 === us) continue;
            if (promoting) {
              for (let f = FLAG_PROMO_Q; f >= FLAG_PROMO_N; f -= 1) moves[n++] = encodeMove(s, t, f);
            } else {
              moves[n++] = encodeMove(s, t);
            }
          } else if (t === this.ep) {
            moves[n++] = encodeMove(s, t, FLAG_EP);
          }
        }
      } else if (type === KNIGHT || type === KING) {
        const deltas = type === KNIGHT ? KNIGHT_DELTAS : KING_DELTAS;
        for (let k = 0; k < 8; k += 1) {
          const t = s + deltas[k];
          if (t & 0x88) continue;
          const target = sq[t];
          if (target === 0) {
            if (!capturesOnly) moves[n++] = encodeMove(s, t);
          } else if (target >> 3 !== us) {
            moves[n++] = encodeMove(s, t);
          }
        }
      } else {
        const deltas = type === BISHOP ? BISHOP_DELTAS : type === ROOK ? ROOK_DELTAS : KING_DELTAS;
        const count = type === QUEEN ? 8 : 4;
        for (let k = 0; k < count; k += 1) {
          const d = deltas[k];
          let t = s + d;
          while (!(t & 0x88)) {
            const target = sq[t];
            if (target === 0) {
              if (!capturesOnly) moves[n++] = encodeMove(s, t);
            } else {
              if (target >> 3 !== us) moves[n++] = encodeMove(s, t);
              break;
            }
            t += d;
          }
        }
      }
    }
    if (!capturesOnly) n = this.generateCastling(moves, n);
    return n;
  }

  private generateCastling(moves: Int32Array, start: number): number {
    const sq = this.sq;
    let n = start;
    if (this.side === WHITE) {
      if (this.castling & 3 && !this.isAttacked(4, BLACK)) {
        if (this.castling & 1 && sq[5] === 0 && sq[6] === 0 && !this.isAttacked(5, BLACK)) moves[n++] = encodeMove(4, 6, FLAG_CASTLE_K);
        if (this.castling & 2 && sq[3] === 0 && sq[2] === 0 && sq[1] === 0 && !this.isAttacked(3, BLACK)) moves[n++] = encodeMove(4, 2, FLAG_CASTLE_Q);
      }
    } else if (this.castling & 12 && !this.isAttacked(116, WHITE)) {
      if (this.castling & 4 && sq[117] === 0 && sq[118] === 0 && !this.isAttacked(117, WHITE)) moves[n++] = encodeMove(116, 118, FLAG_CASTLE_K);
      if (this.castling & 8 && sq[115] === 0 && sq[114] === 0 && sq[113] === 0 && !this.isAttacked(115, WHITE)) moves[n++] = encodeMove(116, 114, FLAG_CASTLE_Q);
    }
    return n;
  }

  /** Plays a pseudo-legal move. If it leaves the own king in check, the move is taken back and false is returned. */
  makeMove(move: number): boolean {
    const from = moveFrom(move);
    const to = moveTo(move);
    const flag = moveFlag(move);
    const us = this.side;
    const piece = this.sq[from];
    const sp = this.sp;
    this.uMove[sp] = move;
    this.uCastling[sp] = this.castling;
    this.uEp[sp] = this.ep;
    this.uHalf[sp] = this.halfmove;
    this.uHashLo[sp] = this.hashLo;
    this.uHashHi[sp] = this.hashHi;

    if (this.ep >= 0) {
      this.hashLo ^= ZEP_LO[this.ep];
      this.hashHi ^= ZEP_HI[this.ep];
    }
    this.hashLo ^= ZC_LO[this.castling];
    this.hashHi ^= ZC_HI[this.castling];

    let captured = this.sq[to];
    this.take(from);
    if (flag === FLAG_EP) captured = this.take(to + (us === WHITE ? -16 : 16));
    else if (captured !== 0) this.take(to);
    this.put(flag >= FLAG_PROMO_N ? (us << 3) | (flag - 3) : piece, to);
    if (flag === FLAG_CASTLE_K) this.put(this.take(from + 3), from + 1);
    else if (flag === FLAG_CASTLE_Q) this.put(this.take(from - 4), from - 1);
    this.uCaptured[sp] = captured;

    if ((piece & 7) === KING) this.kingSq[us] = to;
    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = flag === FLAG_DOUBLE ? (from + to) >> 1 : -1;
    this.hashLo ^= ZC_LO[this.castling] ^ ZSIDE_LO;
    this.hashHi ^= ZC_HI[this.castling] ^ ZSIDE_HI;
    if (this.ep >= 0) {
      this.hashLo ^= ZEP_LO[this.ep];
      this.hashHi ^= ZEP_HI[this.ep];
    }
    this.halfmove = (piece & 7) === PAWN || captured !== 0 ? 0 : this.halfmove + 1;
    if (us === BLACK) this.fullmove += 1;
    this.side = us ^ 1;
    this.sp = sp + 1;

    if (this.isAttacked(this.kingSq[us], us ^ 1)) {
      this.unmakeMove();
      return false;
    }
    return true;
  }

  unmakeMove(): void {
    const sp = this.sp - 1;
    this.sp = sp;
    const move = this.uMove[sp];
    const from = moveFrom(move);
    const to = moveTo(move);
    const flag = moveFlag(move);
    const us = this.side ^ 1;
    this.side = us;
    let piece = this.take(to);
    if (flag >= FLAG_PROMO_N) piece = PAWN | (us << 3);
    this.put(piece, from);
    const captured = this.uCaptured[sp];
    if (flag === FLAG_EP) this.put(captured, to + (us === WHITE ? -16 : 16));
    else if (captured !== 0) this.put(captured, to);
    if (flag === FLAG_CASTLE_K) this.put(this.take(from + 1), from + 3);
    else if (flag === FLAG_CASTLE_Q) this.put(this.take(from - 1), from - 4);
    if ((piece & 7) === KING) this.kingSq[us] = from;
    this.castling = this.uCastling[sp];
    this.ep = this.uEp[sp];
    this.halfmove = this.uHalf[sp];
    this.hashLo = this.uHashLo[sp];
    this.hashHi = this.uHashHi[sp];
    if (us === BLACK) this.fullmove -= 1;
  }

  makeNull(): void {
    const sp = this.sp;
    this.uMove[sp] = 0;
    this.uEp[sp] = this.ep;
    this.uHalf[sp] = this.halfmove;
    this.uHashLo[sp] = this.hashLo;
    this.uHashHi[sp] = this.hashHi;
    if (this.ep >= 0) {
      this.hashLo ^= ZEP_LO[this.ep];
      this.hashHi ^= ZEP_HI[this.ep];
      this.ep = -1;
    }
    this.hashLo ^= ZSIDE_LO;
    this.hashHi ^= ZSIDE_HI;
    this.side ^= 1;
    this.halfmove += 1;
    this.sp = sp + 1;
  }

  unmakeNull(): void {
    const sp = this.sp - 1;
    this.sp = sp;
    this.side ^= 1;
    this.ep = this.uEp[sp];
    this.halfmove = this.uHalf[sp];
    this.hashLo = this.uHashLo[sp];
    this.hashHi = this.uHashHi[sp];
  }

  /** True if the current position already occurred since the last capture or pawn move. */
  isRepetition(): boolean {
    const stop = Math.max(0, this.sp - this.halfmove);
    for (let i = this.sp - 2; i >= stop; i -= 2) {
      if (this.uHashLo[i] === this.hashLo && this.uHashHi[i] === this.hashHi) return true;
    }
    return false;
  }

  /** How many times the current position has occurred in the game so far, including now. */
  repetitions(): number {
    let seen = 1;
    const stop = Math.max(0, this.sp - this.halfmove);
    for (let i = this.sp - 2; i >= stop; i -= 2) {
      if (this.uHashLo[i] === this.hashLo && this.uHashHi[i] === this.hashHi) seen += 1;
    }
    return seen;
  }

  hasNonPawnMaterial(color: number): boolean {
    const base = color << 3;
    return this.count[base | KNIGHT] + this.count[base | BISHOP] + this.count[base | ROOK] + this.count[base | QUEEN] > 0;
  }

  /** No pawns, rooks or queens, and at most one minor piece on the board: nobody can mate. */
  insufficientMaterial(): boolean {
    const c = this.count;
    if (c[PAWN] + c[PAWN + 8] + c[ROOK] + c[ROOK + 8] + c[QUEEN] + c[QUEEN + 8] > 0) return false;
    return c[KNIGHT] + c[BISHOP] + c[KNIGHT + 8] + c[BISHOP + 8] <= 1;
  }

  legalMoves(): number[] {
    const buffer = new Int32Array(256);
    const n = this.generate(buffer, false);
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
      if (this.makeMove(buffer[i])) {
        this.unmakeMove();
        out.push(buffer[i]);
      }
    }
    return out;
  }

  /** Plays a move written as "e2e4" or "e7e8q". Returns false if it is not legal here. */
  playUci(uci: string): boolean {
    const from = parseSquare(uci.slice(0, 2));
    const to = parseSquare(uci.slice(2, 4));
    const promotion = uci.length > 4 ? "nbrq".indexOf(uci[4]) : -1;
    const buffer = new Int32Array(256);
    const n = this.generate(buffer, false);
    for (let i = 0; i < n; i += 1) {
      const move = buffer[i];
      if (moveFrom(move) !== from || moveTo(move) !== to) continue;
      const flag = moveFlag(move);
      if (flag >= FLAG_PROMO_N ? flag - FLAG_PROMO_N !== promotion : promotion >= 0) continue;
      return this.makeMove(move);
    }
    return false;
  }
}

export function perft(board: Board, depth: number): number {
  if (depth === 0) return 1;
  const buffer = new Int32Array(256);
  const n = board.generate(buffer, false);
  let nodes = 0;
  for (let i = 0; i < n; i += 1) {
    if (!board.makeMove(buffer[i])) continue;
    nodes += depth === 1 ? 1 : perft(board, depth - 1);
    board.unmakeMove();
  }
  return nodes;
}

