import type { Color } from "../shared/protocol";

/** For each colour the SHA-256 of the seat key handed to its player, or null while the seat is free. The keys themselves are never stored. */
export type SeatHashes = Record<Color, string | null>;

export interface Claim {
  seat: Color | null;
  /** A new key, only when a free seat was just taken: the server sends it to that browser once. */
  key?: string;
}

const COLORS: Color[] = ["w", "b"];
const KEY_BYTES = 32;

const toHex = (bytes: ArrayBuffer | Uint8Array) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function hashKey(key: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
}

export const newSeatKey = (): string => toHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));

/** Compares two hashes without stopping at the first difference. */
function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function seatOfKey(seats: SeatHashes, key: string | undefined): Promise<Color | null> {
  if (!key) return null;
  const hash = await hashKey(key);
  return COLORS.find((color) => seats[color] !== null && sameHash(seats[color] as string, hash)) ?? null;
}

/**
 * A browser that shows the key of a seat gets that seat back. Otherwise it takes a free seat, chosen at random,
 * which is the colour draw: the first player's colour is random and the second gets the other one. With both seats taken it watches.
 * `seats` is changed in place when a seat is taken.
 */
export async function claimSeat(seats: SeatHashes, key: string | undefined, random: () => number = Math.random): Promise<Claim> {
  const own = await seatOfKey(seats, key);
  if (own) return { seat: own };
  const free = COLORS.filter((color) => seats[color] === null);
  if (free.length === 0) return { seat: null };
  const seat = free[Math.floor(random() * free.length)];
  const fresh = newSeatKey();
  seats[seat] = await hashKey(fresh);
  return { seat, key: fresh };
}
