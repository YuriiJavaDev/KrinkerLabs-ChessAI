import { Chess } from "chess.js";
import { chooseMove, type ChosenMove } from "./simple-engine";

/**
 * Stockfish runs as a separate, unmodified Web Worker and is driven through UCI text commands.
 * If it cannot be loaded or does not answer in time, the built-in engine plays instead.
 */
const ENGINE_DIR = "stockfish/";
const SEARCH_GRACE_MS = 5000;
const THINK_PAUSE_MS = 30;
const EASY_SKILL = 4;
const MEDIUM_SKILL = 12;
const EASY_RANDOM_CHANCE = 0.25;

export interface EngineLevel {
  skill: number;
  movetimeMs: number;
}

let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let stockfishBroken = false;

async function loadWorker(): Promise<Worker> {
  const response = await fetch(`${ENGINE_DIR}engine.json`);
  if (!response.ok) throw new Error(`engine files are missing (${response.status})`);
  const { script } = (await response.json()) as { script: string };
  return new Worker(`${ENGINE_DIR}${script}`);
}

async function search(fen: string, level: EngineLevel): Promise<string> {
  workerPromise ??= loadWorker();
  const worker = await workerPromise;
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (): void => {
      clearTimeout(timer);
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
    timer = setTimeout(() => {
      finish();
      reject(new Error("engine did not answer"));
    }, level.movetimeMs + SEARCH_GRACE_MS);
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage(`setoption name Skill Level value ${level.skill}`);
    worker.postMessage(`position fen ${fen}`);
    worker.postMessage(`go movetime ${level.movetimeMs}`);
  });
}

function depthFor(level: EngineLevel): number {
  if (level.skill <= EASY_SKILL) return 1;
  return level.skill <= MEDIUM_SKILL ? 2 : 3;
}

async function builtInMove(fen: string, level: EngineLevel): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, THINK_PAUSE_MS));
  const game = new Chess(fen);
  const guess = level.skill <= EASY_SKILL && Math.random() < EASY_RANDOM_CHANCE;
  const legal = game.moves({ verbose: true });
  const move: ChosenMove | null | undefined = guess ? legal[Math.floor(Math.random() * legal.length)] : chooseMove(game, depthFor(level));
  if (!move) throw new Error("no legal moves");
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

/** Returns the best move in UCI form, for example "e2e4" or "e7e8q". Stockfish requests run one after another. */
export async function bestMove(fen: string, level: EngineLevel): Promise<string> {
  if (!stockfishBroken) {
    try {
      const result = queue.then(() => search(fen, level));
      queue = result.catch(() => undefined);
      return await result;
    } catch (error) {
      stockfishBroken = true;
      workerPromise = null;
      console.warn("Stockfish is unavailable, the built-in engine plays instead:", error);
    }
  }
  return builtInMove(fen, level);
}
