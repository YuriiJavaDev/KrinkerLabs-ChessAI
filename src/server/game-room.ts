import { Chess } from "chess.js";
import type { Color, ErrorCode, GameState, ServerMessage } from "../shared/protocol";
import { statusOf } from "../shared/status";
import { parseClientMessage } from "./message";
import { MessageRate } from "./rate";
import { resignationOf } from "./resign";
import { claimSeat, type SeatHashes } from "./seats";

/** What is kept for a game: the moves and, per colour, only the hash of the seat key. No names, addresses or other data of the players. */
interface SavedGame {
  v: 2;
  pgn: string;
  seats: SeatHashes;
  /** Absent in records saved before resigning existed. */
  resigned?: Color | null;
}

interface SocketTag {
  seat: Color | null;
}

const SAVE_KEY = "game";
/** Two players and a few watchers; more sockets on one game are refused. */
const MAX_SOCKETS = 12;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10_000;
/** A game nobody has opened for this long is deleted, so the storage does not grow without end. */
export const ROOM_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CLOSE_POLICY = 1008;

/** One chess game. The server is the only judge of moves; the record of the game is overwritten after every move. */
export class GameRoom {
  private game = new Chess();
  private seats: SeatHashes = { w: null, b: null };
  private resigned: Color | null = null;
  private readonly rates = new Map<WebSocket, MessageRate>();

  constructor(private readonly ctx: DurableObjectState) {
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<SavedGame | { pgn: string }>(SAVE_KEY);
      if (!saved) return;
      if (saved.pgn) this.game.loadPgn(saved.pgn);
      // Records from before the seat keys kept the browsers' own ids; those seats start free again.
      if ("v" in saved && saved.v === 2) {
        this.seats = saved.seats;
        this.resigned = saved.resigned ?? null;
      }
    });
  }

  async fetch(): Promise<Response> {
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response("This game is full", { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ seat: null } satisfies SocketTag);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (!this.rateOf(ws).allow(Date.now())) {
      this.sendError(ws, "too_fast");
      return ws.close(CLOSE_POLICY, "too fast");
    }
    const message = parseClientMessage(raw);
    if (!message) return this.sendError(ws, "bad_message");
    if (message.type === "join") await this.join(ws, message.key);
    else if (message.type === "resign") await this.resign(ws);
    else await this.move(ws, message);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.leave(ws);
  }

  /** Deletes a game nobody has opened for ROOM_TTL_MS; a game that is open waits for another period. */
  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length > 0) {
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return;
    }
    await this.ctx.storage.deleteAll();
  }

  private async join(ws: WebSocket, key: string | undefined): Promise<void> {
    const claim = await claimSeat(this.seats, key);
    ws.serializeAttachment({ seat: claim.seat } satisfies SocketTag);
    if (claim.key) {
      this.send(ws, { type: "seat", key: claim.key });
      await this.save();
    }
    this.broadcast();
  }

  private async move(ws: WebSocket, request: { from: string; to: string; promotion?: string }): Promise<void> {
    const seat = this.seatOfSocket(ws);
    if (this.resigned) return this.sendError(ws, "game_over");
    if (!seat || seat !== this.game.turn() || !this.isReady()) return this.sendError(ws, "not_your_turn");
    try {
      this.game.move({ from: request.from, to: request.to, promotion: request.promotion });
    } catch {
      return this.sendError(ws, "illegal_move");
    }
    await this.save();
    this.broadcast();
  }

  /** Tells the others that a player has left, so they see the opponent is away. */
  private leave(ws: WebSocket): void {
    this.rates.delete(ws);
    this.broadcast(ws);
  }

  private async resign(ws: WebSocket): Promise<void> {
    const outcome = resignationOf({ seat: this.seatOfSocket(ws), ready: this.isReady(), over: this.game.isGameOver(), resigned: this.resigned });
    if (outcome !== "w" && outcome !== "b") return this.sendError(ws, outcome);
    this.resigned = outcome;
    await this.save();
    this.broadcast();
  }

  private rateOf(ws: WebSocket): MessageRate {
    let rate = this.rates.get(ws);
    if (!rate) {
      rate = new MessageRate(RATE_LIMIT, RATE_WINDOW_MS);
      this.rates.set(ws, rate);
    }
    return rate;
  }

  private seatOfSocket(ws: WebSocket): Color | null {
    const tag = ws.deserializeAttachment() as SocketTag | null;
    return tag?.seat ?? null;
  }

  private isReady(): boolean {
    return this.seats.w !== null && this.seats.b !== null;
  }

  private async save(): Promise<void> {
    await this.ctx.storage.put(SAVE_KEY, { v: 2, pgn: this.game.pgn(), seats: this.seats, resigned: this.resigned } satisfies SavedGame);
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
  }

  private lastMove(): { from: string; to: string } | null {
    const last = this.game.history({ verbose: true }).at(-1);
    return last ? { from: last.from, to: last.to } : null;
  }

  private present(sockets: WebSocket[]): Record<Color, boolean> {
    const seats = sockets.map((ws) => this.seatOfSocket(ws));
    return { w: seats.includes("w"), b: seats.includes("b") };
  }

  private broadcast(leaving?: WebSocket): void {
    const sockets = this.ctx.getWebSockets().filter((ws) => ws !== leaving && ws.readyState === WebSocket.OPEN);
    const shared = {
      type: "state" as const,
      fen: this.game.fen(),
      history: this.game.history(),
      turn: this.game.turn(),
      ready: this.isReady(),
      status: statusOf(this.game),
      last: this.lastMove(),
      resigned: this.resigned,
      present: this.present(sockets),
    };
    for (const ws of sockets) {
      const state: GameState = { ...shared, seat: this.seatOfSocket(ws) };
      this.send(ws, state);
    }
  }

  private sendError(ws: WebSocket, code: ErrorCode): void {
    this.send(ws, { type: "error", code });
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      /* the socket closed in between; its close handler tidies up */
    }
  }
}
