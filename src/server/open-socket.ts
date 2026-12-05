import { DEFAULT_ALLOWED_ORIGINS, isAllowedOrigin } from "./origin";

/**
 * Hands a game socket to the game's GameRoom. Used both by this repository's own worker and by the site's worker,
 * which serves the online games of krinkerlabs.com/play/chess/ itself.
 */
export function openGameSocket(request: Request, rooms: DurableObjectNamespace, roomId: string, allowed: string = DEFAULT_ALLOWED_ORIGINS): Promise<Response> | Response {
  if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
  if (!isAllowedOrigin(request.headers.get("Origin"), request.url, allowed)) {
    return new Response("This site may not open a game", { status: 403 });
  }
  return rooms.get(rooms.idFromName(roomId)).fetch(request);
}
