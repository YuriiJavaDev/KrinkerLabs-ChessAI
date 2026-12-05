// The name the player shows to the opponent in online games; kept in this browser only.
const NAME_KEY = "krinkerlabs.chess.name";

export function storedName(): string | null {
  try {
    return localStorage.getItem(NAME_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

export function keepName(name: string): string | null {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 20) || null;
  try {
    if (clean) localStorage.setItem(NAME_KEY, clean);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    /* storage blocked: the name lasts while the page is open */
  }
  return clean;
}
