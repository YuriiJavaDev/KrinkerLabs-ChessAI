/** Stockfish runs as a separate, unmodified Web Worker and is driven through UCI text commands. */
const STOCKFISH_URL = "stockfish/stockfish.js";

export interface EngineLevel {
  skill: number;
  movetimeMs: number;
}

let worker: Worker | null = null;

function engine(): Worker {
  worker ??= new Worker(STOCKFISH_URL);
  return worker;
}

/** Returns the best move in UCI form, for example "e2e4" or "e7e8q". */
export function bestMove(fen: string, level: EngineLevel): Promise<string> {
  return new Promise((resolve) => {
    const w = engine();
    const onMessage = (event: MessageEvent): void => {
      const match = /^bestmove (\S+)/.exec(String(event.data));
      if (!match) return;
      w.removeEventListener("message", onMessage);
      resolve(match[1]);
    };
    w.addEventListener("message", onMessage);
    w.postMessage(`setoption name Skill Level value ${level.skill}`);
    w.postMessage(`position fen ${fen}`);
    w.postMessage(`go movetime ${level.movetimeMs}`);
  });
}
