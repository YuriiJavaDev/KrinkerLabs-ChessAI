import type { Chess, Square } from "chess.js";
import type { Color } from "../shared/protocol";

export interface BoardView {
  picked: Square | null;
  targets: string[];
  check: string | null;
  last: { from: string; to: string } | null;
}

/** Placeholder glyphs; replaced by the vector piece set once it is drawn. */
export const GLYPH: Record<string, string> = { k: "\u265A", q: "\u265B", r: "\u265C", b: "\u265D", n: "\u265E", p: "\u265F" };
export const TEXT_PRESENTATION = "\uFE0E";
const FILES = "abcdefgh";
const ARROWS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** Draws the board from the viewer's side. Pointer input is handled by drag.ts; the keyboard is handled here. */
export function drawBoard(root: HTMLElement, game: Chess, seat: Color, view: BoardView, onPick: (square: Square) => void): void {
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = [0, 1, 2, 3, 4, 5, 6, 7];
  if (seat === "b") {
    rows.reverse();
    cols.reverse();
  }
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.square : undefined;
  const grid = game.board();
  const cells: HTMLElement[] = [];
  for (const r of rows) {
    for (const c of cols) {
      const index = cells.length;
      const square = `${FILES[c]}${8 - r}` as Square;
      const cell = document.createElement("div");
      cell.className = "sq";
      cell.dataset.square = square;
      cell.setAttribute("role", "button");
      cell.setAttribute("aria-label", square);
      cell.tabIndex = -1;
      if ((r + c) % 2 === 1) cell.classList.add("dark");
      if (view.last && (square === view.last.from || square === view.last.to)) cell.classList.add("last");
      if (square === view.check) cell.classList.add("check");
      if (square === view.picked) cell.classList.add("picked");
      if (view.targets.includes(square)) cell.classList.add("target");
      const piece = grid[r][c];
      if (piece) {
        cell.classList.add("occupied");
        const glyph = document.createElement("span");
        glyph.className = `piece ${piece.color}`;
        glyph.textContent = GLYPH[piece.type] + TEXT_PRESENTATION;
        cell.append(glyph);
      }
      cell.addEventListener("keydown", (event) => {
        const arrow = ARROWS[event.key];
        if (arrow) {
          event.preventDefault();
          const row = Math.floor(index / 8) + arrow[0];
          const col = (index % 8) + arrow[1];
          if (row >= 0 && row < 8 && col >= 0 && col < 8) cells[row * 8 + col].focus();
        } else if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onPick(square);
        }
      });
      cells.push(cell);
    }
  }
  root.replaceChildren(...cells);
  const keep = cells.find((cell) => cell.dataset.square === focused);
  (keep ?? cells[0]).tabIndex = 0;
  keep?.focus({ preventScroll: true });
}

function strip(className: string, items: string[]): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.append(
    ...items.map((item) => {
      const span = document.createElement("span");
      span.textContent = item;
      return span;
    }),
  );
  return el;
}

/** Letters and numbers around the board, as on a classical board, from the viewer's side. */
export function drawCoords(root: HTMLElement, seat: Color): void {
  const files = [...(seat === "w" ? "abcdefgh" : "hgfedcba")];
  const ranks = [...(seat === "w" ? "87654321" : "12345678")];
  root.replaceChildren(strip("files top", files), strip("files bottom", files), strip("ranks left", ranks), strip("ranks right", ranks));
}
