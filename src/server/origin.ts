/** The sites whose pages may open a game socket when the variable ALLOWED_ORIGINS is not set. */
export const DEFAULT_ALLOWED_ORIGINS = "https://krinkerlabs.com";

/**
 * Whether a page from `origin` may open a game socket: the worker's own pages and the sites listed in `allowed`
 * (comma separated, for example "https://krinkerlabs.com,https://yuriijavadev.github.io"). It stops another site
 * from playing in a visitor's name; a browser always sends the Origin of a WebSocket, so a missing one is refused.
 */
export function isAllowedOrigin(origin: string | null, requestUrl: string, allowed: string = DEFAULT_ALLOWED_ORIGINS): boolean {
  if (!origin) return false;
  if (origin === new URL(requestUrl).origin) return true;
  return allowed
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, ""))
    .includes(origin);
}
