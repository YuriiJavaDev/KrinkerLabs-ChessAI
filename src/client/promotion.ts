import type { Color } from "../shared/protocol";
import { GLYPH, TEXT_PRESENTATION } from "./board";

const CHOICES = ["q", "r", "b", "n"] as const;
export type PromotionPiece = (typeof CHOICES)[number];

/** Shows the pawn promotion dialog and resolves with the chosen piece. */
export function askPromotion(color: Color): Promise<PromotionPiece> {
  const dialog = document.getElementById("promo") as HTMLElement;
  const row = dialog.querySelector<HTMLElement>(".promo-row") as HTMLElement;
  return new Promise((resolve) => {
    row.replaceChildren(
      ...CHOICES.map((piece) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `piece-choice ${color}`;
        button.textContent = GLYPH[piece] + TEXT_PRESENTATION;
        button.addEventListener("click", () => {
          dialog.hidden = true;
          resolve(piece);
        });
        return button;
      }),
    );
    dialog.hidden = false;
  });
}
