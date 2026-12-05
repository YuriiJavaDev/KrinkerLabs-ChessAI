import { GameRoom } from "./game-room";
import { DEFAULT_ALLOWED_ORIGINS } from "./origin";
import { openGameSocket } from "./open-socket";
import { roomIdOf } from "./room-path";

export { GameRoom };

interface Env {
  GAME_ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  /** Comma-separated sites whose pages may play here, besides the worker's own pages. */
  ALLOWED_ORIGINS?: string;
}

/** The game on its own (npm run dev, or a worker of its own): the page and its online games from one address. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const roomId = roomIdOf(new URL(request.url).pathname);
    if (!roomId) return env.ASSETS.fetch(request);
    return openGameSocket(request, env.GAME_ROOM, roomId, env.ALLOWED_ORIGINS ?? DEFAULT_ALLOWED_ORIGINS);
  },
};
