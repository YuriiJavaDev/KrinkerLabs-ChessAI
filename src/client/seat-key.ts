// The secret key of the player's seat in each online game. Only this browser has it; the server keeps only its hash.
const PREFIX = "krinkerlabs.chess.seat.";
const LOCK_PREFIX = "krinkerlabs.chess.tab.";

export interface SeatKeyStore {
  get(): string | undefined;
  set(key: string): void;
  /** Lets another tab of this browser take the seat over, for example when this tab leaves the game. */
  release(): void;
}

type KeyValue = Pick<Storage, "getItem" | "setItem">;

/**
 * Where a tab keeps its seat key. The first tab of a browser that opens a game keeps it in the browser's storage,
 * so a reload or a return later gets the same seat back. Another tab of the same browser opening the same game
 * (testing alone, or two people at one computer) keeps its key only in memory: it shows no key to the server
 * and so becomes the second player instead of a second copy of the first one.
 */
export function seatKeyStore(roomId: string, ownsGame: boolean, storage: KeyValue | null, release: () => void = () => {}): SeatKeyStore {
  let memory: string | undefined;
  const persistent = ownsGame && storage;
  return {
    get() {
      if (!persistent) return memory;
      try {
        return persistent.getItem(PREFIX + roomId) ?? memory;
      } catch {
        return memory;
      }
    },
    set(key) {
      memory = key;
      if (!persistent) return;
      try {
        persistent.setItem(PREFIX + roomId, key);
      } catch {
        /* storage blocked: the seat lasts while the page is open */
      }
    },
    release,
  };
}

function browserStorage(): KeyValue | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Opens the seat key store of this tab. A Web Lock per game tells whether another tab of this browser already plays it;
 * the lock is held until release() or until the tab closes. Without Web Locks every tab uses the browser's storage.
 */
export async function openSeatKeyStore(roomId: string): Promise<SeatKeyStore> {
  const storage = browserStorage();
  if (!navigator.locks) return seatKeyStore(roomId, true, storage);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const owns = await new Promise<boolean>((answer) => {
    void navigator.locks
      .request(LOCK_PREFIX + roomId, { ifAvailable: true }, (lock) => {
        answer(lock !== null);
        return lock ? held : undefined;
      })
      .catch(() => answer(true));
  });
  return seatKeyStore(roomId, owns, storage, release);
}
