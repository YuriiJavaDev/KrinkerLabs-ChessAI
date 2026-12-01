import type { Color } from "../shared/protocol";
import { GLYPH, TEXT_PRESENTATION } from "./board";
import { t } from "./i18n";

const FLIPS = 10;
const FLIP_MS = 90;
const HOLD_MS = 1300;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Shows the colour draw: the king flips between white and black and settles on the result. */
export async function showDraw(result: Color): Promise<void> {
  const dialog = document.getElementById("draw") as HTMLElement;
  const glyph = dialog.querySelector<HTMLElement>(".draw-glyph") as HTMLElement;
  const text = dialog.querySelector<HTMLElement>(".draw-result") as HTMLElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = (color: Color): void => {
    glyph.className = `draw-glyph ${color}`;
    glyph.textContent = GLYPH.k + TEXT_PRESENTATION;
  };
  text.textContent = "";
  dialog.hidden = false;
  if (!calm) {
    for (let i = 0; i < FLIPS; i += 1) {
      show(i % 2 === 0 ? "w" : "b");
      await sleep(FLIP_MS);
    }
  }
  show(result);
  text.textContent = t(result === "w" ? "youWhite" : "youBlack");
  await sleep(HOLD_MS);
  dialog.hidden = true;
}
