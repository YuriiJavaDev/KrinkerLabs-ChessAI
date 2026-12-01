import { GameRoom } from "./game-room";

export { GameRoom };

interface Env {
  GAME_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
}

const SOCKET_PATH = /^\/ws\/([A-Za-z0-9_-]{6,32})$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const match = SOCKET_PATH.exec(new URL(request.url).pathname);
    if (!match) return env.ASSETS.fetch(request);
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const room = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(match[1]));
    return room.fetch(request);
  },
};
