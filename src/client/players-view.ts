import type { Color } from "../shared/protocol";
import type { PlayerRow } from "./players";

interface Line {
  item: HTMLLIElement;
  avatar: HTMLSpanElement;
  name: HTMLSpanElement;
  input: HTMLInputElement;
  sub: HTMLSpanElement;
  dot: HTMLSpanElement;
}

export interface PlayersViewText {
  sideName(side: Color): string;
  you: string;
  online: string;
  away: string;
  namePlaceholder: string;
}

const MAX_NAME = 20;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: Element): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

/**
 * The players panel: a round avatar, the name, the colour and, online, whether the player is here.
 * The two lines are built once and only updated, so the name field keeps the cursor while the game goes on.
 */
export function createPlayersView(list: HTMLElement, onRename: (name: string) => void) {
  const lines: Line[] = [0, 1].map(() => {
    const item = el("li", "player", list);
    const avatar = el("span", "avatar", item);
    avatar.setAttribute("aria-hidden", "true");
    const text = el("span", "player-text", item);
    const name = el("span", "player-name", text);
    const input = el("input", "player-input", text);
    input.type = "text";
    input.maxLength = MAX_NAME;
    input.setAttribute("autocomplete", "nickname");
    input.addEventListener("change", () => onRename(input.value));
    input.addEventListener("keydown", (event) => event.key === "Enter" && input.blur());
    const sub = el("span", "player-sub", text);
    const dot = el("span", "presence", item);
    return { item, avatar, name, input, sub, dot };
  });

  return {
    update(rows: PlayerRow[], text: PlayersViewText): void {
      rows.forEach((row, i) => {
        const line = lines[i];
        line.avatar.textContent = row.avatar;
        line.avatar.style.setProperty("--hue", String(row.hue));
        line.name.textContent = row.name;
        line.name.hidden = row.editable;
        line.input.hidden = !row.editable;
        line.input.placeholder = text.namePlaceholder;
        line.input.setAttribute("aria-label", text.namePlaceholder);
        if (row.editable && document.activeElement !== line.input) line.input.value = row.name === text.you ? "" : row.name;
        line.sub.textContent = row.you ? `${text.sideName(row.side)} · ${text.you}` : text.sideName(row.side);
        line.dot.hidden = row.online === null;
        line.dot.classList.toggle("here", row.online === true);
        line.dot.title = row.online ? text.online : text.away;
        line.item.classList.toggle("mine", row.you);
      });
    },
  };
}
