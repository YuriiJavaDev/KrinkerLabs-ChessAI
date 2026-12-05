import { GameRoom } from "./game-room";
import { DEFAULT_ALLOWED_ORIGINS, isAllowedOrigin } from "./origin";

export { GameRoom };

interface Env {
  GAME_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  /** Comma-separated sites whose pages may play here, for example https://krinkerlabs.com. */
  ALLOWED_ORIGINS?: string;
}

const SOCKET_PATH = /^\/ws\/([A-Za-z0-9_-]{6,32})$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const match = SOCKET_PATH.exec(new URL(request.url).pathname);
    if (!match) return env.ASSETS.fetch(request);
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    if (!isAllowedOrigin(request.headers.get("Origin"), request.url, env.ALLOWED_ORIGINS ?? DEFAULT_ALLOWED_ORIGINS)) {
      return new Response("This site may not open a game", { status: 403 });
    }
    const room = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(match[1]));
    return room.fetch(request);
  },
};
