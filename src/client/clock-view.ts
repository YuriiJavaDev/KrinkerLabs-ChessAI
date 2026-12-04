import type { Color } from "../shared/protocol";
import { formatClock, type GameClock } from "./clock";

const NS = "http://www.w3.org/2000/svg";
const TICK_MS = 100;
const LOW_MS = 30_000;
const SIDES: readonly Color[] = ["w", "b"];
const CENTER_X: Record<Color, number> = { w: 80, b: 240 };
const CENTER_Y = 112;
const RADIUS = 52;
const KING: Record<Color, string> = { w: "\u2654\uFE0E", b: "\u265A\uFE0E" };

type Attrs = Record<string, string | number>;

interface Dial {
  rim: SVGElement;
  button: SVGElement;
  minute: SVGElement;
  second: SVGElement;
  readout: SVGElement;
}

export interface ClockHandlers {
  onToggle(): void;
  onFlag(side: Color): void;
}

export interface ClockView {
  attach(clock: GameClock | null): void;
}

function node(tag: string, attrs: Attrs, parent: Element, text = ""): SVGElement {
  const el = document.createElementNS(NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}

function gradient(defs: Element, id: string, from: string, to: string): void {
  const g = node("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  node("stop", { offset: 0, "stop-color": from }, g);
  node("stop", { offset: 1, "stop-color": to }, g);
}

function buildDial(root: Element, side: Color, onToggle: () => void): Dial {
  const cx = CENTER_X[side];
  const cy = CENTER_Y;
  node("rect", { x: cx - 14, y: 40, width: 28, height: 10, fill: "#0e0719" }, root);
  const button = node("g", { class: "clock-button", role: "button", tabindex: 0, "data-i18n-label": "clockPause" }, root);
  node("rect", { x: cx - 44, y: 10, width: 88, height: 34, rx: 10, fill: "url(#clock-button)", stroke: "#7a4b0c", "stroke-width": 2 }, button);
  const white = side === "w";
  node(
    "text",
    {
      x: cx,
      y: 33,
      "text-anchor": "middle",
      "font-size": 15,
      "font-weight": 800,
      fill: white ? "#ffffff" : "#000000",
      // White text gets a thin dark outline so that it stays readable on the yellow button.
      stroke: white ? "#7a4b0c" : "none",
      "stroke-width": 2.5,
      "stroke-linejoin": "round",
      "paint-order": "stroke",
      "data-i18n": white ? "sideWhite" : "sideBlack",
    },
    button,
    white ? "White" : "Black",
  );
  button.addEventListener("click", onToggle);
  button.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key !== "Enter" && (event as KeyboardEvent).key !== " ") return;
    event.preventDefault();
    onToggle();
  });
  const rim = node("circle", { cx, cy, r: RADIUS, fill: "#efe6d0", stroke: "#8c7a5b", "stroke-width": 4, class: "clock-rim" }, root);
  for (let i = 0; i < 60; i += 1) {
    const angle = (i * Math.PI) / 30;
    const major = i % 5 === 0;
    const inner = major ? 40 : 45;
    node("line", { x1: cx + Math.sin(angle) * inner, y1: cy - Math.cos(angle) * inner, x2: cx + Math.sin(angle) * 49, y2: cy - Math.cos(angle) * 49, stroke: "#2a1d3a", "stroke-width": major ? 2 : 1 }, root);
  }
  node("polygon", { points: `${cx - 5},${cy - 57} ${cx + 5},${cy - 57} ${cx},${cy - 49}`, fill: "#c0392b" }, root);
  node("text", { x: cx, y: cy - 16, "text-anchor": "middle", "font-size": 15, fill: "#2a1d3a" }, root, KING[side]);
  const readout = node("text", { x: cx, y: cy + 26, "text-anchor": "middle", "font-size": 12, "font-family": "monospace", "font-weight": 700, fill: "#2a1d3a" }, root);
  const minute = node("line", { x1: cx, y1: cy + 6, x2: cx, y2: cy - 33, stroke: "#2a1d3a", "stroke-width": 3.4, "stroke-linecap": "round" }, root);
  const second = node("line", { x1: cx, y1: cy + 8, x2: cx, y2: cy - 44, stroke: "#c0392b", "stroke-width": 1.4, "stroke-linecap": "round" }, root);
  node("circle", { cx, cy, r: 3.5, fill: "#2a1d3a" }, root);
  return { rim, button, minute, second, readout };
}

/**
 * An analogue chess clock: two dials whose hands move clockwise towards 12 as the time runs out,
 * and two buttons. The button of the side that has just moved is pressed down.
 */
export function createClockView(root: SVGSVGElement, handlers: ClockHandlers): ClockView {
  root.replaceChildren();
  const defs = node("defs", {}, root);
  gradient(defs, "clock-case", "#3b2a5e", "#1a1030");
  gradient(defs, "clock-button", "#ffd98a", "#e08a1f");
  node("rect", { x: 6, y: 40, width: 308, height: 144, rx: 18, fill: "url(#clock-case)", stroke: "#0e0719", "stroke-width": 2 }, root);
  const dials: Record<Color, Dial> = { w: buildDial(root, "w", handlers.onToggle), b: buildDial(root, "b", handlers.onToggle) };
  let clock: GameClock | null = null;
  let reported = false;

  const paint = (current: GameClock, now: number): void => {
    for (const side of SIDES) {
      const dial = dials[side];
      const ms = current.remaining(side, now);
      const seconds = ms / 1000;
      const cx = CENTER_X[side];
      dial.minute.setAttribute("transform", `rotate(${360 - seconds / 10} ${cx} ${CENTER_Y})`);
      dial.second.setAttribute("transform", `rotate(${360 - (seconds % 60) * 6} ${cx} ${CENTER_Y})`);
      dial.readout.textContent = formatClock(ms);
      dial.rim.classList.toggle("active", current.active === side);
      dial.rim.classList.toggle("low", ms > 0 && ms < LOW_MS);
      dial.button.classList.toggle("pressed", current.active !== null && current.active !== side);
    }
  };

  setInterval(() => {
    if (!clock) return;
    const now = performance.now();
    paint(clock, now);
    const side = clock.flagged(now);
    if (side && !reported) {
      reported = true;
      handlers.onFlag(side);
    }
  }, TICK_MS);

  return {
    attach(next) {
      clock = next;
      reported = false;
      if (next) paint(next, performance.now());
    },
  };
}
