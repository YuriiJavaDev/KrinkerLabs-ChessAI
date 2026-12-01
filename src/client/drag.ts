import type { Square } from "chess.js";

export interface DragHandlers {
  canDrag(square: Square): boolean;
  onGrab(square: Square): void;
  onTap(square: Square): void;
  onDrop(from: Square, to: Square): void;
}

const THRESHOLD_PX = 6;

function squareOf(element: Element | null): Square | null {
  const cell = element?.closest<HTMLElement>(".sq");
  return (cell?.dataset.square as Square | undefined) ?? null;
}

/** A flat copy of the piece that follows the pointer, so the board's tilt does not distort it. */
function makeGhost(root: HTMLElement, square: Square): HTMLElement | null {
  const source = root.querySelector<HTMLElement>(`.sq[data-square="${square}"] .piece`);
  if (!source) return null;
  const ghost = source.cloneNode(true) as HTMLElement;
  ghost.classList.add("ghost");
  ghost.style.fontSize = getComputedStyle(source).fontSize;
  document.body.append(ghost);
  source.classList.add("lifted");
  return ghost;
}

/** Mouse and touch: press a piece to select it, drag it to a square, or tap a square to move there. */
export function enableDrag(root: HTMLElement, handlers: DragHandlers): void {
  let start: { square: Square; x: number; y: number; grabbed: boolean } | null = null;
  let ghost: HTMLElement | null = null;

  root.addEventListener("pointerdown", (event) => {
    const square = squareOf(event.target as Element);
    if (event.button !== 0 || start || !square) return;
    const grabbed = handlers.canDrag(square);
    start = { square, x: event.clientX, y: event.clientY, grabbed };
    if (grabbed) handlers.onGrab(square);
  });

  window.addEventListener("pointermove", (event) => {
    if (!start || !start.grabbed) return;
    if (!ghost) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < THRESHOLD_PX) return;
      ghost = makeGhost(root, start.square);
    }
    if (!ghost) return;
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
  });

  const finish = (event: PointerEvent): void => {
    if (!start) return;
    const { square, grabbed } = start;
    const dragged = ghost !== null;
    ghost?.remove();
    ghost = null;
    start = null;
    if (dragged) {
      const target = squareOf(document.elementFromPoint(event.clientX, event.clientY));
      if (target && target !== square) handlers.onDrop(square, target);
      else handlers.onGrab(square);
    } else if (!grabbed) {
      handlers.onTap(square);
    }
  };
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}
