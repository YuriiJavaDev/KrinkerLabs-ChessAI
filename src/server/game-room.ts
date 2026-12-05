import { Chess } from "chess.js";
import type { Color, ErrorCode, GameState, ServerMessage } from "../shared/protocol";
import { statusOf } from "../shared/status";
import { parseClientMessage } from "./message";
import { clockAfterMove, flaggedAt, newMatchClock, readClock, stopClock, type MatchClock } from "./match-clock";
import { MessageRate } from "./rate";
import { resignationOf } from "./resign";
import { restoreGame } from "./saved-game";
import { claimSeat, type SeatHashes } from "./seats";

type Names = Record<Color, string | null>;

/**
 * What is kept for a game: the moves, per colour only the hash of the seat key, the clock and the names the players
 * chose to show each other. No addresses or other data of the players; the whole record goes 30 days after the last visit.
 * Fields after `seats` are absent in records saved by earlier versions.
 */
interface SavedGame {
  v: 2;
  /** The moves in standard notation; records of earlier versions have `pgn` instead. */
  moves?: string[];
  pgn?: string;
  seats: SeatHashes;
  resigned?: Color | null;
  flagged?: Color | null;
  /** Whether the first visitor has set the time control; until then a join may still set it. */
  configured?: boolean;
  clock?: MatchClock | null;
  names?: Names;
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
  private flagged: Color | null = null;
  private configured = false;
  private clock: MatchClock | null = null;
  private names: Names = { w: null, b: null };
  private readonly rates = new Map<WebSocket, MessageRate>();

  constructor(private readonly ctx: DurableObjectState) {
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<SavedGame | { pgn: string }>(SAVE_KEY);
      if (!saved) return;
      this.game = restoreGame(saved);
      // Records from before the seat keys kept the browsers' own ids; those seats start free again.
      this.configured = true;
      if ("v" in saved && saved.v === 2) {
        this.seats = saved.seats;
        this.resigned = saved.resigned ?? null;
        this.flagged = saved.flagged ?? null;
        this.clock = saved.clock ?? null;
        this.names = saved.names ?? { w: null, b: null };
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
    if (message.type === "join") await this.join(ws, message);
    else if (message.type === "resign") await this.resign(ws);
    else if (message.type === "name") await this.rename(ws, message.name);
    else if (message.type === "flag") await this.checkFlag();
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

  private async join(ws: WebSocket, request: { key?: string; time?: number; name?: string }): Promise<void> {
    let changed = false;
    if (!this.configured) {
      // The one who opens a new game chooses its time control; whoever comes later plays with it.
      this.clock = newMatchClock(request.time ?? 0);
      this.configured = true;
      changed = true;
    }
    const claim = await claimSeat(this.seats, request.key);
    ws.serializeAttachment({ seat: claim.seat } satisfies SocketTag);
    if (claim.key) {
      this.send(ws, { type: "seat", key: claim.key });
      changed = true;
    }
    if (claim.seat && request.name && this.names[claim.seat] !== request.name) {
      this.names[claim.seat] = request.name;
      changed = true;
    }
    if (changed) await this.save();
    this.broadcast();
  }

  private async rename(ws: WebSocket, name: string | null): Promise<void> {
    const seat = this.seatOfSocket(ws);
    if (!seat || this.names[seat] === name) return;
    this.names[seat] = name;
    await this.save();
    this.broadcast();
  }

  /** Either player's page reports a fallen flag; the server checks it against its own clock, so a wrong report changes nothing. */
  private async checkFlag(): Promise<void> {
    if (!this.clock || this.isOver()) return;
    const side = flaggedAt(this.clock, Date.now());
    if (!side) return;
    this.endOnTime(side);
    await this.save();
    this.broadcast();
  }

  private endOnTime(side: Color): void {
    this.flagged = side;
    if (this.clock) this.clock = stopClock(this.clock, Date.now());
  }

  private isOver(): boolean {
    return this.game.isGameOver() || this.resigned !== null || this.flagged !== null;
  }

  private async move(ws: WebSocket, request: { from: string; to: string; promotion?: string }): Promise<void> {
    const seat = this.seatOfSocket(ws);
    if (this.isOver()) return this.sendError(ws, "game_over");
    if (!seat || seat !== this.game.turn() || !this.isReady()) return this.sendError(ws, "not_your_turn");
    const now = Date.now();
    const clock = this.clock && clockAfterMove(this.clock, seat, now);
    if (clock === "flag") {
      this.endOnTime(seat);
      await this.save();
      this.broadcast();
      return;
    }
    try {
      this.game.move({ from: request.from, to: request.to, promotion: request.promotion });
    } catch {
      return this.sendError(ws, "illegal_move");
    }
    this.clock = clock && this.game.isGameOver() ? stopClock(clock, now) : clock;
    await this.save();
    this.broadcast();
  }

  /** Tells the others that a player has left, so they see the opponent is away. */
  private leave(ws: WebSocket): void {
    this.rates.delete(ws);
    this.broadcast(ws);
  }

  private async resign(ws: WebSocket): Promise<void> {
    const outcome = resignationOf({ seat: this.seatOfSocket(ws), ready: this.isReady(), over: this.game.isGameOver() || this.flagged !== null, resigned: this.resigned });
    if (outcome !== "w" && outcome !== "b") return this.sendError(ws, outcome);
    this.resigned = outcome;
    if (this.clock) this.clock = stopClock(this.clock, Date.now());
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
    const record: SavedGame = {
      v: 2,
      moves: this.game.history(),
      seats: this.seats,
      resigned: this.resigned,
      flagged: this.flagged,
      configured: this.configured,
      clock: this.clock,
      names: this.names,
    };
    await this.ctx.storage.put(SAVE_KEY, record);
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
      flagged: this.flagged,
      clock: this.clock && readClock(this.clock, Date.now()),
      names: this.names,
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
