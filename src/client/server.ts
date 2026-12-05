/** The worker that runs the online games (wrangler.toml, name "krinkerlabs-chess"). The site's policy for /play/* must allow it in connect-src. */
export const GAME_SERVER_HOST = "krinkerlabs-chess.java69ed.workers.dev";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

type Place = Pick<Location, "protocol" | "host" | "hostname">;

/**
 * The address of a game's socket. The page talks to its own host when the worker itself serves it (or `wrangler dev` on this computer);
 * a copy of the game on another site, such as krinkerlabs.com/play/chess/, talks to the game worker.
 */
export function socketUrl(roomId: string, place: Place): string {
  const own = place.host === GAME_SERVER_HOST || LOCAL_HOSTS.includes(place.hostname);
  if (!own) return `wss://${GAME_SERVER_HOST}/ws/${roomId}`;
  return `${place.protocol === "https:" ? "wss" : "ws"}://${place.host}/ws/${roomId}`;
}

/** 96 random bits as 16 letters, digits, "-" and "_": an invitation link that cannot be guessed. */
export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}
