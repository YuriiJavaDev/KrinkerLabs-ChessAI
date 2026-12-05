import type { ClientMessage } from "../shared/protocol";

/** A message longer than this is not one of ours. */
export const MAX_MESSAGE_LENGTH = 512;

const SQUARE = /^[a-h][1-8]$/;
const PROMOTION = /^[qrbn]$/;
const SEAT_KEY = /^[0-9a-f]{64}$/;

export const isSeatKey = (value: unknown): value is string => typeof value === "string" && SEAT_KEY.test(value);

/** Reads a message from a browser. Anything that is not exactly a join, a move or a resignation gives null, so nothing unchecked reaches the game or the storage. */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const message = data as Record<string, unknown>;
  if (message.type === "resign") return { type: "resign" };
  if (message.type === "join") return isSeatKey(message.key) ? { type: "join", key: message.key } : { type: "join" };
  if (message.type !== "move") return null;
  const { from, to, promotion } = message;
  if (typeof from !== "string" || typeof to !== "string" || !SQUARE.test(from) || !SQUARE.test(to)) return null;
  if (promotion === undefined || promotion === null) return { type: "move", from, to };
  return typeof promotion === "string" && PROMOTION.test(promotion) ? { type: "move", from, to, promotion } : null;
}
