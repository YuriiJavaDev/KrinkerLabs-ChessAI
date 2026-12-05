import type { Color } from "../shared/protocol";

export type PlayMode = "online" | "computer" | "local";

/** One line of the players panel. `online` is null where presence means nothing (the computer, one device). */
export interface PlayerRow {
  side: Color;
  name: string;
  you: boolean;
  online: boolean | null;
  /** The player's own line in an online game: the name can be typed there. */
  editable: boolean;
  avatar: string;
  hue: number;
}

export interface PlayersInput {
  mode: PlayMode;
  seat: Color;
  /** The side shown at the bottom of the board: its player is shown at the bottom of the panel too. */
  bottom: Color;
  names: Record<Color, string | null>;
  present: Record<Color, boolean>;
  myName: string | null;
  labels: { you: string; opponent: string; computer: string; white: string; black: string };
}

const PIECE: Record<Color, string> = { w: "♔︎", b: "♚︎" };

/** The first letter of a name, as a capital, for the round avatar. */
export function initialOf(name: string): string {
  const first = Array.from(name.trim())[0] ?? "?";
  return first.toLocaleUpperCase();
}

/** A colour for the avatar that stays the same for the same name (0-359 on the colour wheel). */
export function hueOf(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return hash % 360;
}

function row(side: Color, name: string, you: boolean, online: boolean | null, editable: boolean, avatar = initialOf(name)): PlayerRow {
  return { side, name, you, online, editable, avatar, hue: hueOf(name) };
}

/** Who plays whom, top line first: the player of the top side of the board, then the one at the bottom. */
export function playerRows(input: PlayersInput): PlayerRow[] {
  const { mode, seat, bottom, names, present, myName, labels } = input;
  const colorName = (side: Color) => (side === "w" ? labels.white : labels.black);
  const lineOf = (side: Color): PlayerRow => {
    if (mode === "local") return row(side, colorName(side), false, null, false, PIECE[side]);
    const mine = side === seat;
    if (mode === "computer") return mine ? row(side, myName ?? labels.you, true, null, false) : row(side, labels.computer, false, null, false, "AI");
    if (mine) return row(side, myName ?? names[side] ?? labels.you, true, true, true);
    return row(side, names[side] ?? labels.opponent, false, present[side], false);
  };
  const top: Color = bottom === "w" ? "b" : "w";
  return [lineOf(top), lineOf(bottom)];
}
