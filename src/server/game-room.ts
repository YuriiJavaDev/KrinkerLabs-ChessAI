import { Chess } from "chess.js";
import type { ClientMessage, Color, GameState, ServerMessage } from "../shared/protocol";
import { statusOf } from "../shared/status";

interface SavedGame {
  pgn: string;
  seats: Record<Color, string | null>;
}

interface SocketTag {
  playerId: string;
}

const SAVE_KEY = "game";
const COLORS: Color[] = ["w", "b"];

/** One chess game. The server is the only judge of moves; the file of the game is overwritten after every move. */
export class GameRoom {
  private game = new Chess();
  private seats: Record<Color, string | null> = { w: null, b: null };

  constructor(private readonly ctx: DurableObjectState) {
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<SavedGame>(SAVE_KEY);
      if (!saved) return;
      if (saved.pgn) this.game.loadPgn(saved.pgn);
      this.seats = saved.seats;
    });
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    let message: ClientMessage;
    try {
      message = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      return this.send(ws, { type: "error", code: "bad_message" });
    }
    if (message.type === "join") await this.join(ws, message.playerId);
    else if (message.type === "move") await this.move(ws, message);
  }

  private async join(ws: WebSocket, playerId: string): Promise<void> {
    ws.serializeAttachment({ playerId } satisfies SocketTag);
    if (!this.seatOf(playerId)) this.takeRandomSeat(playerId);
    await this.save();
    this.broadcast();
  }

  private async move(ws: WebSocket, request: { from: string; to: string; promotion?: string }): Promise<void> {
    const seat = this.seatOfSocket(ws);
    if (!seat || seat !== this.game.turn() || !this.isReady()) {
      return this.send(ws, { type: "error", code: "not_your_turn" });
    }
    try {
      this.game.move({ from: request.from, to: request.to, promotion: request.promotion });
    } catch {
      return this.send(ws, { type: "error", code: "illegal_move" });
    }
    await this.save();
    this.broadcast();
  }

  /** The first player to join gets a random colour, which is the draw; the second gets the other one. */
  private takeRandomSeat(playerId: string): void {
    const free = COLORS.filter((color) => !this.seats[color]);
    if (free.length === 0) return;
    this.seats[free[Math.floor(Math.random() * free.length)]] = playerId;
  }

  private seatOf(playerId: string): Color | null {
    return COLORS.find((color) => this.seats[color] === playerId) ?? null;
  }

  private seatOfSocket(ws: WebSocket): Color | null {
    const tag = ws.deserializeAttachment() as SocketTag | null;
    return tag ? this.seatOf(tag.playerId) : null;
  }

  private isReady(): boolean {
    return this.seats.w !== null && this.seats.b !== null;
  }

  private save(): Promise<void> {
    return this.ctx.storage.put(SAVE_KEY, { pgn: this.game.pgn(), seats: this.seats } satisfies SavedGame);
  }

  private lastMove(): { from: string; to: string } | null {
    const last = this.game.history({ verbose: true }).at(-1);
    return last ? { from: last.from, to: last.to } : null;
  }

  private broadcast(): void {
    const shared = {
      type: "state" as const,
      fen: this.game.fen(),
      history: this.game.history(),
      turn: this.game.turn(),
      ready: this.isReady(),
      status: statusOf(this.game),
      last: this.lastMove(),
    };
    for (const ws of this.ctx.getWebSockets()) {
      const state: GameState = { ...shared, seat: this.seatOfSocket(ws) };
      this.send(ws, state);
    }
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    ws.send(JSON.stringify(message));
  }
}
