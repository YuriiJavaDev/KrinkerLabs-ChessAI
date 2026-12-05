/** The longest name a player can show to the opponent, in letters. */
export const MAX_NAME_LENGTH = 20;

// Letters and digits of any language with their accents, spaces and a few joining marks; everything else is dropped.
const NOT_ALLOWED = /[^\p{L}\p{M}\p{N} ._'-]/gu;

/**
 * The name a player chose, made safe to store and to show: only letters, digits, spaces and . _ ' -,
 * single spaces, at most MAX_NAME_LENGTH letters. Anything else, or nothing left, gives null (the player stays unnamed).
 */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(NOT_ALLOWED, " ").replace(/\s+/g, " ").trim();
  const letters = Array.from(name).slice(0, MAX_NAME_LENGTH).join("").trim();
  return letters === "" ? null : letters;
}
