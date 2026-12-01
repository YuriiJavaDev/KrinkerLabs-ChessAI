/** Stockfish runs as a separate, unmodified Web Worker and is driven through UCI text commands. */
const ENGINE_DIR = "stockfish/";

export interface EngineLevel {
  skill: number;
  movetimeMs: number;
}

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

async function loadWorker(): Promise<Worker> {
  const response = await fetch(`${ENGINE_DIR}engine.json`);
  if (!response.ok) throw new Error("engine files are missing");
  const { script } = (await response.json()) as { script: string };
  return new Worker(`${ENGINE_DIR}${script}`);
}

async function search(fen: string, level: EngineLevel): Promise<string> {
  workerPromise ??= loadWorker();
  let worker: Worker;
  try {
    worker = await workerPromise;
  } catch (error) {
    workerPromise = null;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const finish = (): void => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    };
    const onMessage = (event: MessageEvent): void => {
      const match = /^bestmove (\S+)/.exec(String(event.data));
      if (!match) return;
      finish();
      resolve(match[1]);
    };
    const onError = (): void => {
      finish();
      reject(new Error("engine failed"));
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage(`setoption name Skill Level value ${level.skill}`);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go movetime ${level.movetimeMs}`);
  });
}

/** Returns the best move in UCI form, for example "e2e4" or "e7e8q". Requests run one after another. */
export function bestMove(fen: string, level: EngineLevel): Promise<string> {
  const result = queue.then(() => search(fen, level));
  queue = result.catch(() => undefined);
  return result;
}
