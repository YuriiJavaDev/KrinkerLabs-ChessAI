import type { ClientMessage, GameState, ServerMessage } from "../shared/protocol";
import { openSeatKeyStore, type SeatKeyStore } from "./seat-key";
import { socketUrl } from "./server";

export type LinkState = "connecting" | "open" | "reconnecting" | "offline";

const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 15_000;

/** Waits longer after every failed try: 1, 2, 4, 8 seconds, then every 15 seconds. */
export function retryDelay(attempt: number): number {
  return Math.min(FIRST_RETRY_MS * 2 ** attempt, LONGEST_RETRY_MS);
}

interface Handlers {
  onState(state: GameState): void;
  onLink(state: LinkState): void;
  /** What the player brings to the game on every (re)connection: the time control for a new game and their name. */
  joinDetails(): { time: number; name: string | null };
}

/**
 * The socket of one online game. It sends the seat key on every (re)connection, keeps a key the server hands out,
 * and after a lost connection keeps trying again, so a short drop on a phone does not end the game.
 * A game that could never be reached is reported as offline instead.
 */
export class RoomConnection {
  private socket: WebSocket | null = null;
  private attempt = 0;
  private everOpen = false;
  private closed = false;
  private retryTimer = 0;
  private keys: SeatKeyStore | null = null;
  private readonly retryNow = () => this.reconnect();

  constructor(
    private readonly roomId: string,
    private readonly handlers: Handlers,
  ) {
    addEventListener("online", this.retryNow);
    this.handlers.onLink("connecting");
    void openSeatKeyStore(roomId).then((keys) => {
      this.keys = keys;
      if (this.closed) keys.release();
      else this.connect();
    });
  }

  sendMove(from: string, to: string, promotion?: string): void {
    this.send({ type: "move", from, to, promotion });
  }

  sendResign(): void {
    this.send({ type: "resign" });
  }

  sendName(name: string | null): void {
    this.send({ type: "name", name });
  }

  /** Asks the server to check a fallen flag; it decides by its own clock. */
  sendFlag(): void {
    this.send({ type: "flag" });
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.retryTimer);
    removeEventListener("online", this.retryNow);
    this.socket?.close();
    this.socket = null;
    this.keys?.release();
  }

  private send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private connect(): void {
    this.handlers.onLink(this.everOpen ? "reconnecting" : "connecting");
    const ws = new WebSocket(socketUrl(this.roomId, location.href));
    this.socket = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.everOpen = true;
      this.handlers.onLink("open");
      const { time, name } = this.handlers.joinDetails();
      this.send({ type: "join", key: this.keys?.get(), time, name: name ?? undefined });
    };
    ws.onmessage = (event) => this.receive(JSON.parse(event.data as string) as ServerMessage);
    ws.onclose = () => {
      if (this.closed || this.socket !== ws) return;
      if (!this.everOpen) return this.handlers.onLink("offline");
      this.handlers.onLink("reconnecting");
      this.retryTimer = window.setTimeout(() => this.connect(), retryDelay(this.attempt++));
    };
  }

  private reconnect(): void {
    if (this.closed || !this.everOpen || this.socket?.readyState === WebSocket.OPEN) return;
    clearTimeout(this.retryTimer);
    const stale = this.socket;
    this.socket = null;
    stale?.close();
    this.attempt = 0;
    this.connect();
  }

  private receive(message: ServerMessage): void {
    if (message.type === "seat") this.keys?.set(message.key);
    else if (message.type === "state") this.handlers.onState(message);
  }
}
