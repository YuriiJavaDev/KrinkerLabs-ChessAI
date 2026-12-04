/** The computer player runs in a Web Worker (engine-worker.js), so that thinking never freezes the page. */
export type LevelName = "easy" | "medium" | "strong" | "max";

const WORKER_URL = "engine-worker.js";
const REPLY_TIMEOUT_MS = 30_000;

interface Pending {
  resolve(move: string): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function failAll(error: Error): void {
  for (const request of pending.values()) {
    clearTimeout(request.timer);
    request.reject(error);
  }
  pending.clear();
  worker?.terminate();
  worker = null;
}

function engineWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(WORKER_URL);
  created.addEventListener("message", (event: MessageEvent<{ id: number; move?: string; error?: string }>) => {
    const { id, move, error } = event.data;
    const request = pending.get(id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(id);
    if (move) request.resolve(move);
    else request.reject(new Error(error ?? "no move"));
  });
  created.addEventListener("error", () => failAll(new Error("engine worker failed")));
  worker = created;
  return created;
}

/** The computer's reply to the game so far (moves as "e2e4", "e7e8q"), as a move of the same form. */
export function bestMove(moves: string[], level: LevelName): Promise<string> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("engine did not answer"));
    }, REPLY_TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    engineWorker().postMessage({ id, moves, level });
  });
}
