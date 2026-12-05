const ROOM_IN_PATH = /\/ws\/([A-Za-z0-9_-]{6,32})$/;

/** The game id at the end of a socket address (…/ws/<id>), or null when the path is not a game socket. */
export function roomIdOf(pathname: string): string | null {
  return ROOM_IN_PATH.exec(pathname)?.[1] ?? null;
}
