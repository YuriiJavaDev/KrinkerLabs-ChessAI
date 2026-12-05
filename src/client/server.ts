/**
 * The address of a game's socket: "ws/<id>" next to the page, so the same build works wherever it is served.
 * On the site (krinkerlabs.com/play/chess/) the site's worker answers /play/chess/ws/<id>; the game's own worker answers /ws/<id>.
 */
export function socketUrl(roomId: string, pageUrl: string): string {
  const url = new URL(`ws/${roomId}`, pageUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.hash = "";
  url.search = "";
  return url.href;
}

/** 96 random bits as 16 letters, digits, "-" and "_": an invitation link that cannot be guessed. */
export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}
