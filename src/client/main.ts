import { Chess, type Square } from "chess.js";
import type { Color, ServerMessage } from "../shared/protocol";
import { statusOf, type GameStatus } from "../shared/status";
import { drawBoard } from "./board";
import { brandMark } from "./brand";
import { bestMove, type EngineLevel } from "./engine";
import { applyLanguage, initialLanguage, isLang, t, type Lang, type StatusKey } from "./i18n";
import { startLens } from "./lens";
import { playMove, toggleSound } from "./sound";

const COMPUTER_LEVEL: EngineLevel = { skill: 8, movetimeMs: 600 };
const PLAYER_ID_KEY = "krinkerlabs.chess.player";
const COPIED_MS = 1500;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const boardEl = byId("board");
const statusEl = byId("status");
const langEl = byId<HTMLSelectElement>("lang");
const menuEl = byId("menu");
const continueEl = byId("continue");
const copyEl = byId("copy-link");
const bugEl = byId<HTMLAnchorElement>("bug");

let game = new Chess();
let seat: Color = "w";
let started = false;
let playable = false;
let status: GameStatus = "playing";
let picked: Square | null = null;
let moveCount = -1;
let socket: WebSocket | null = null;
let submit: (from: string, to: string) => void = () => {};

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
  if (!playable) return "waiting";
  if (status !== "playing") return status;
  return game.turn() === seat ? "yourTurn" : "opponentTurn";
}

function render(): void {
  const targets = picked ? game.moves({ square: picked, verbose: true }).map((m) => m.to) : [];
  drawBoard(boardEl, game, seat, { picked, targets }, onPick);
  statusEl.textContent = started ? t(statusKey()) : "";
}

function noteMoves(count: number): void {
  if (moveCount >= 0 && count > moveCount) playMove();
  moveCount = count;
}

function onPick(square: Square): void {
  if (picked && game.moves({ square: picked, verbose: true }).some((m) => m.to === square)) {
    const from = picked;
    picked = null;
    submit(from, square);
    return;
  }
  const piece = game.get(square);
  const mine = playable && game.turn() === seat && piece && piece.color === seat;
  picked = mine ? square : null;
  render();
}

function enterGame(): void {
  started = true;
  moveCount = -1;
  picked = null;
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
  picked = null;
  noteMoves(message.history.length);
  render();
}

function beginOnline(roomId: string): void {
  enterGame();
  game = new Chess();
  playable = false;
  location.hash = roomId;
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${scheme}://${location.host}/ws/${roomId}`);
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ type: "join", playerId: playerId() }));
  ws.onmessage = (event) => onServerMessage(JSON.parse(event.data as string) as ServerMessage);
  submit = (from, to) => ws.send(JSON.stringify({ type: "move", from, to, promotion: "q" }));
  render();
}

async function computerReply(): Promise<void> {
  if (game.isGameOver() || game.turn() === seat) return;
  const uci = await bestMove(game.fen(), COMPUTER_LEVEL);
  game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  status = statusOf(game);
  noteMoves(game.history().length);
  render();
}

function beginComputer(): void {
  enterGame();
  history.replaceState(null, "", location.pathname + location.search);
  game = new Chess();
  seat = Math.random() < 0.5 ? "w" : "b";
  playable = true;
  status = "playing";
  submit = (from, to) => {
    game.move({ from, to, promotion: "q" });
    status = statusOf(game);
    noteMoves(game.history().length);
    render();
    void computerReply();
  };
  render();
  void computerReply();
}

function showMenu(): void {
  continueEl.hidden = !started;
  menuEl.hidden = false;
}

function setLanguage(lang: Lang): void {
  applyLanguage(lang);
  bugEl.href = `https://krinkerlabs.com/${lang}/contact/`;
  render();
}

function copyInvite(): void {
  void navigator.clipboard.writeText(location.href);
  copyEl.textContent = t("copied");
  setTimeout(() => (copyEl.textContent = t("copyLink")), COPIED_MS);
}

byId("brand").replaceChildren(brandMark("CHESS"));
byId("brand").setAttribute("aria-label", "KrinkerLabs Chess");
langEl.addEventListener("change", () => isLang(langEl.value) && setLanguage(langEl.value));
byId("play-online").addEventListener("click", () => beginOnline(newId()));
byId("play-computer").addEventListener("click", beginComputer);
continueEl.addEventListener("click", () => (menuEl.hidden = true));
byId("b-menu").addEventListener("click", showMenu);
byId("b-sound").addEventListener("click", (event) => {
  (event.currentTarget as HTMLElement).style.opacity = toggleSound() ? "1" : "0.45";
});
copyEl.addEventListener("click", copyInvite);

const lang = initialLanguage();
langEl.value = lang;
setLanguage(lang);
startLens(byId<HTMLCanvasElement>("lens-canvas"));
const invite = location.hash.slice(1);
if (invite) beginOnline(invite);
