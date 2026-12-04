import type { BookPositions } from "./book.ts";
import { Engine, type LevelName } from "./engine.ts";

interface Request {
  id: number;
  moves: string[];
  level: LevelName;
}

const engine = new Engine();

// Extra opening moves from real games, if a book file was published next to the game (see tools/build-book.ts).
fetch("book.json")
  .then((response) => (response.ok ? response.json() : null))
  .then((data: { positions?: BookPositions } | null) => {
    if (data?.positions) engine.book.merge(data.positions);
  })
  .catch(() => undefined);

self.addEventListener("message", (event: MessageEvent<Request>) => {
  const { id, moves, level } = event.data;
  try {
    self.postMessage({ id, move: engine.bestMove(moves, level) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
});
