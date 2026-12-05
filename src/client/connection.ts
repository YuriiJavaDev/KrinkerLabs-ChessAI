import type { GameState, ServerMessage } from "../shared/protocol";
import { keepSeatKey, seatKeyFor } from "./seat-key";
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
  private readonly retryNow = () => this.reconnect();

  constructor(
    private readonly roomId: string,
    private readonly handlers: Handlers,
  ) {
    addEventListener("online", this.retryNow);
    this.connect();
  }

  sendMove(from: string, to: string, promotion?: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "move", from, to, promotion }));
  }

  sendResign(): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type: "resign" }));
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.retryTimer);
    removeEventListener("online", this.retryNow);
    this.socket?.close();
    this.socket = null;
  }

  private connect(): void {
    this.handlers.onLink(this.everOpen ? "reconnecting" : "connecting");
    const ws = new WebSocket(socketUrl(this.roomId, location.href));
    this.socket = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.everOpen = true;
      this.handlers.onLink("open");
      ws.send(JSON.stringify({ type: "join", key: seatKeyFor(this.roomId) }));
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
    if (message.type === "seat") keepSeatKey(this.roomId, message.key);
    else if (message.type === "state") this.handlers.onState(message);
  }
}
