import { Chess, type Square } from "chess.js";
import type { Color, ServerMessage } from "../shared/protocol";
import { statusOf, type GameStatus } from "../shared/status";
import { drawBoard } from "./board";
import { brandMark } from "./brand";
import { enableDrag } from "./drag";
import { bestMove, type EngineLevel } from "./engine";
import { applyLanguage, initialLanguage, isLang, t, type Key, type Lang, type StatusKey } from "./i18n";
import { startLens } from "./lens";
import { askPromotion } from "./promotion";
import { playMove, toggleSound } from "./sound";
import { formatMoves, kingSquare, pgnOf } from "./view";

const LEVELS: Record<string, EngineLevel> = {
  easy: { skill: 3, movetimeMs: 300 },
  medium: { skill: 9, movetimeMs: 600 },
  strong: { skill: 17, movetimeMs: 1200 },
};
const PLAYER_ID_KEY = "krinkerlabs.chess.player";
const COPIED_MS = 1500;
const BRAND_PRODUCT = "CHESSAI";

type Mode = "online" | "computer";
interface LastMove {
  from: string;
  to: string;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const boardEl = byId("board");
const statusEl = byId("status");
const movesEl = byId("moves");
const langEl = byId<HTMLSelectElement>("lang");
const levelEl = byId<HTMLSelectElement>("level");
const menuEl = byId("menu");
const continueEl = byId("continue");
const undoEl = byId("undo");
const copyLinkEl = byId("copy-link");
const copyPgnEl = byId("copy-pgn");

let game = new Chess();
let seat: Color = "w";
let mode: Mode = "online";
let started = false;
let playable = false;
let status: GameStatus = "playing";
let picked: Square | null = null;
let played: string[] = [];
let last: LastMove | null = null;
let moveCount = -1;
let session = 0;
let engineBusy = false;
let engineFailed = false;
let socket: WebSocket | null = null;
let submit: (from: string, to: string, promotion?: string) => void = () => {};

function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

function playerId(): string {
  try {
    const saved = localStorage.getItem(PLAYER_ID_KEY);
    if (saved) return saved;
    const created = newId();
    localStorage.setItem(PLAYER_ID_KEY, created);
    return created;
  } catch {
    return newId();
  }
}

function statusKey(): StatusKey {
  if (engineFailed) return "engineError";
  if (!playable) return "waiting";
  if (status === "checkmate") return game.turn() === seat ? "lost" : "won";
  if (status !== "playing") return status;
  return game.turn() === seat ? "yourTurn" : "opponentTurn";
}

function render(): void {
  const targets = picked ? game.moves({ square: picked, verbose: true }).map((m) => m.to) : [];
  const check = game.isCheck() ? kingSquare(game, game.turn()) : null;
  drawBoard(boardEl, game, seat, { picked, targets, check, last }, onPick);
  statusEl.textContent = started ? t(statusKey()) : "";
  movesEl.textContent = formatMoves(played);
  movesEl.scrollTop = movesEl.scrollHeight;
  copyLinkEl.hidden = mode !== "online";
  undoEl.hidden = mode !== "computer";
}

function noteMoves(count: number): void {
  if (moveCount >= 0 && count > moveCount) playMove();
  moveCount = count;
}

function afterMove(): void {
  status = statusOf(game);
  played = game.history();
  noteMoves(played.length);
  render();
}

function canMove(square: Square): boolean {
  const piece = game.get(square);
  return playable && game.turn() === seat && !!piece && piece.color === seat;
}

function isLegal(from: Square, to: Square): boolean {
  return game.moves({ square: from, verbose: true }).some((m) => m.to === to);
}

async function tryMove(from: Square, to: Square): Promise<void> {
  const promotes = game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion);
  submit(from, to, promotes ? await askPromotion(seat) : undefined);
}

function onPick(square: Square): void {
  if (picked && isLegal(picked, square)) {
    const from = picked;
    picked = null;
    void tryMove(from, square);
    return;
  }
  picked = canMove(square) ? square : null;
  render();
}

function onDrop(from: Square, to: Square): void {
  if (isLegal(from, to)) {
    picked = null;
    void tryMove(from, to);
  } else {
    render();
  }
}

function enterGame(next: Mode): void {
  started = true;
  mode = next;
  session += 1;
  moveCount = -1;
  picked = null;
  played = [];
  last = null;
  engineBusy = false;
  engineFailed = false;
  menuEl.hidden = true;
  socket?.close();
  socket = null;
}

function onServerMessage(message: ServerMessage): void {
  if (message.type !== "state") return;
  game = new Chess(message.fen);
  seat = message.seat ?? "w";
  playable = message.ready && message.seat !== null;
  status = message.status;
  played = message.history;
  last = message.last;
  picked = null;
  noteMoves(played.length);
  render();
}

function beginOnline(roomId: string): void {
  enterGame("online");
  game = new Chess();
  playable = false;
  status = "playing";
  location.hash = roomId;
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${scheme}://${location.host}/ws/${roomId}`);
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: "join", playerId: playerId() }));
  ws.onmessage = (event) => onServerMessage(JSON.parse(event.data as string) as ServerMessage);
  submit = (from, to, promotion) => ws.send(JSON.stringify({ type: "move", from, to, promotion }));
  render();
}

async function computerReply(): Promise<void> {
  if (game.isGameOver() || game.turn() === seat || engineBusy) return;
  const mine = session;
  engineBusy = true;
  try {
    const uci = await bestMove(game.fen(), LEVELS[levelEl.value] ?? LEVELS.medium);
    if (mine !== session) return;
    const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    last = { from: move.from, to: move.to };
    afterMove();
  } catch {
    if (mine === session) {
      engineFailed = true;
      render();
    }
  } finally {
    if (mine === session) engineBusy = false;
  }
}

function beginComputer(): void {
  enterGame("computer");
  history.replaceState(null, "", location.pathname + location.search);
  game = new Chess();
  seat = Math.random() < 0.5 ? "w" : "b";
  playable = true;
  status = "playing";
  submit = (from, to, promotion) => {
    game.move({ from, to, promotion });
    last = { from, to };
    afterMove();
    void computerReply();
  };
  render();
  void computerReply();
}

/** Takes back the player's last move together with the computer's answer to it. */
function undoMove(): void {
  const floor = seat === "b" ? 1 : 0;
  if (mode !== "computer" || engineBusy || game.history().length <= floor) return;
  do {
    game.undo();
  } while (game.turn() !== seat && game.history().length > floor);
  const previous = game.history({ verbose: true }).at(-1);
  last = previous ? { from: previous.from, to: previous.to } : null;
  picked = null;
  engineFailed = false;
  status = statusOf(game);
  played = game.history();
  moveCount = played.length;
  render();
}

function showMenu(): void {
  continueEl.hidden = !started;
  menuEl.hidden = false;
}

function setLanguage(lang: Lang): void {
  applyLanguage(lang);
  document.querySelectorAll<HTMLAnchorElement>("a[data-bug]").forEach((link) => {
    link.href = `https://krinkerlabs.com/${lang}/contact/`;
  });
  render();
}

function copyText(button: HTMLElement, text: string, label: Key): void {
  void navigator.clipboard.writeText(text);
  button.textContent = t("copied");
  setTimeout(() => (button.textContent = t(label)), COPIED_MS);
}

for (const id of ["brand", "brand-top"]) {
  byId(id).replaceChildren(brandMark(BRAND_PRODUCT));
  byId(id).setAttribute("aria-label", "KrinkerLabs ChessAI");
}
langEl.addEventListener("change", () => isLang(langEl.value) && setLanguage(langEl.value));
byId("play-online").addEventListener("click", () => beginOnline(newId()));
byId("play-computer").addEventListener("click", beginComputer);
continueEl.addEventListener("click", () => (menuEl.hidden = true));
byId("b-menu").addEventListener("click", showMenu);
byId("b-sound").addEventListener("click", (event) => {
  (event.currentTarget as HTMLElement).style.opacity = toggleSound() ? "1" : "0.45";
});
undoEl.addEventListener("click", undoMove);
copyLinkEl.addEventListener("click", () => copyText(copyLinkEl, location.href, "copyLink"));
copyPgnEl.addEventListener("click", () => copyText(copyPgnEl, pgnOf(played), "copyPgn"));
enableDrag(boardEl, {
  canDrag: canMove,
  onGrab: (square) => {
    picked = square;
    render();
  },
  onTap: onPick,
  onDrop,
});

const lang = initialLanguage();
langEl.value = lang;
setLanguage(lang);
startLens(byId<HTMLCanvasElement>("lens-canvas"));
const invite = location.hash.slice(1);
if (invite) beginOnline(invite);
