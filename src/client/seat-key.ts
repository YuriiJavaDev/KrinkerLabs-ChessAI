// The secret key of the player's seat in each online game. Only this browser has it; the server keeps only its hash.
const PREFIX = "krinkerlabs.chess.seat.";

export function seatKeyFor(roomId: string): string | undefined {
  try {
    return localStorage.getItem(PREFIX + roomId) ?? undefined;
  } catch {
    return undefined;
  }
}

export function keepSeatKey(roomId: string, key: string): void {
  try {
    localStorage.setItem(PREFIX + roomId, key);
  } catch {
    /* storage blocked: the seat lasts while the page is open */
  }
}
