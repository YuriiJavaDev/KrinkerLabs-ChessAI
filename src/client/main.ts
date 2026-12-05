import { Chess, type Square } from "chess.js";
import type { Color, GameState } from "../shared/protocol";
import { statusOf, type GameStatus } from "../shared/status";
import { drawBoard, drawCoords } from "./board";
import { brandMark } from "./brand";
import { bindChoice } from "./choice";
import { GameClock } from "./clock";
import { createClockView } from "./clock-view";
import { ConfirmButton } from "./confirm-button";
import { RoomConnection, type LinkState } from "./connection";
import { showDraw } from "./draw";
import { enableDrag } from "./drag";
import { bestMove, type LevelName } from "./engine";
import { applyLanguage, initialLanguage, isLang, t, type Key, type Lang, type StatusKey } from "./i18n";
import { startLens } from "./lens";
import { askPromotion } from "./promotion";
import { browserInviteTools, sendInvite } from "./invite";
import { keepName, storedName } from "./player-name";
import { playerRows } from "./players";
import { createPlayersView } from "./players-view";
import { enhanceSelect } from "./select";
import { newRoomId } from "./server";
import { playMove, toggleSound } from "./sound";
import { kingSquare, pgnOf, resultOf, scoreRows } from "./view";

const LEVEL_NAMES: readonly string[] = ["easy", "medium", "strong", "max"];
const THEME_KEY = "krinkerlabs.chess.theme";
const COPIED_MS = 1500;
/** The note "link copied, send it" stays a little longer than "Copied": it says what to do next. */
const INVITE_NOTE_MS = 5000;
const MOVE_ROWS = 10;
const BRAND_PRODUCT = "CHESSAI";

type Mode = "online" | "computer" | "local";
interface LastMove {
  from: string;
  to: string;
}

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const boardEl = byId("board");
const coordsEl = byId("coords");
const statusEl = byId("status");
const movesEl = byId("moves");
const clockBoxEl = byId("clock-box");
const langEl = byId<HTMLSelectElement>("lang");
const levelEl = byId<HTMLSelectElement>("level");
const menuEl = byId("menu");
const menuNoteEl = byId("menu-note");
const continueEl = byId("continue");
const undoEl = byId("undo");
const copyLinkEl = byId("copy-link");
const copyPgnEl = byId("copy-pgn");
const resignEl = byId<HTMLButtonElement>("resign");
const playersBoxEl = byId("players-box");

let game = new Chess();
let seat: Color = "w";
let mode: Mode = "online";
let started = false;
let playable = false;
let link: LinkState = "open";
let opponentAway = false;
let watching = false;
let paused = false;
let flagged: Color | null = null;
/** The colour that resigned in this game, or null. */
let resigned: Color | null = null;
let clock: GameClock | null = null;
let drawShown = false;
let viewFlipped = false;
let status: GameStatus = "playing";
let picked: Square | null = null;
let played: string[] = [];
let last: LastMove | null = null;
let moveCount = -1;
let session = 0;
let engineBusy = false;
let engineFailed = false;
let room: RoomConnection | null = null;
let roomId = "";
let names: Record<Color, string | null> = { w: null, b: null };
let present: Record<Color, boolean> = { w: false, b: false };
let myName = storedName();
let submit: (from: string, to: string, promotion?: string) => void = () => {};

const clockView = createClockView(document.getElementById("clock") as unknown as SVGSVGElement, { onToggle: togglePause, onFlag });
const resignButton = new ConfirmButton(resignEl, () => ({ normal: t("resign"), confirm: t("resignConfirm") }), resign);
const playersView = createPlayersView(byId("players"), rename);
const langSelect = enhanceSelect(langEl);
const levelSelect = enhanceSelect(levelEl);

function storedTheme(): string {
  try {
    return localStorage.getItem(THEME_KEY) ?? "violet";
  } catch {
    return "violet";
  }
}

function setTheme(theme: string): void {
  document.body.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable, the choice is not remembered */
  }
}

const sideChoice = bindChoice(byId("side-choice"), "draw");
const clockChoice = bindChoice(byId("clock-choice"), "600");
const themeChoice = bindChoice(byId("theme-choice"), storedTheme(), setTheme);
const viewChoice = bindChoice(byId("view-choice"), "w", (value) => {
  viewFlipped = value !== seat;
  render();
});

/** The side shown at the bottom of the board: the player's own colour unless the view was flipped. */
function viewSide(): Color {
  return viewFlipped ? (seat === "w" ? "b" : "w") : seat;
}

function statusKey(): StatusKey {
  if (link === "offline") return "offline";
  if (link === "reconnecting") return "reconnecting";
  if (engineFailed) return "engineError";
  if (watching) return "watching";
  if (!playable) return "waiting";
  if (flagged) return flagged === "w" ? "timeBlack" : "timeWhite";
  if (resigned) return resigned === "w" ? "resignWhite" : "resignBlack";
  if (status === "checkmate") return game.turn() === "w" ? "mateBlack" : "mateWhite";
  if (status === "draw") return "draw";
  if (opponentAway) return "opponentAway";
  if (paused) return "paused";
  if (status === "check") return "check";
  if (mode === "local") return game.turn() === "w" ? "whiteMove" : "blackMove";
  return game.turn() === seat ? "yourTurn" : "opponentTurn";
}

function scoreRow(cells: string[]): HTMLElement {
  const item = document.createElement("li");
  for (const text of cells) {
    const cell = document.createElement("span");
    cell.textContent = text;
    item.append(cell);
  }
  return item;
}

/** The score sheet always has room for MOVE_ROWS rows, so the panel keeps its size; longer games scroll. */
function renderMoves(): void {
  const stickToEnd = movesEl.scrollTop + movesEl.clientHeight >= movesEl.scrollHeight - 4;
  const rows = scoreRows(played).map((row) => scoreRow([`${row.number}.`, row.white, row.black]));
  rows[rows.length - 1]?.classList.add("current");
  const blanks = Array.from({ length: Math.max(0, MOVE_ROWS - rows.length) }, () => scoreRow(["", "", ""]));
  movesEl.replaceChildren(...rows, ...blanks);
  if (stickToEnd) movesEl.scrollTop = movesEl.scrollHeight;
}

function levelName(): LevelName {
  return (LEVEL_NAMES.includes(levelEl.value) ? levelEl.value : "medium") as LevelName;
}

function render(): void {
  const targets = picked ? game.moves({ square: picked, verbose: true }).map((m) => m.to) : [];
  const check = game.isCheck() ? kingSquare(game, game.turn()) : null;
  const side = viewSide();
  drawBoard(boardEl, game, side, { picked, targets, check, last }, onPick);
  drawCoords(coordsEl, side);
  viewChoice.set(side);
  renderMoves();
  statusEl.textContent = started ? t(statusKey()) : "";
  clockBoxEl.hidden = clock === null;
  // The invitation is the one thing to do while the opponent has not come; the record makes sense once there are moves.
  copyLinkEl.hidden = !(mode === "online" && started && !playable && !watching && link === "open");
  copyPgnEl.hidden = played.length === 0;
  undoEl.hidden = mode !== "computer";
  resignEl.hidden = !started || !playable || finished();
  renderPlayers(side);
}

function renderPlayers(bottom: Color): void {
  playersBoxEl.hidden = !started;
  if (!started) return;
  const level = levelEl.selectedOptions[0]?.textContent ?? "";
  const labels = { you: t("you"), opponent: t("opponent"), computer: `${t("computer")} · ${level}`, white: t("sideWhite"), black: t("sideBlack") };
  const rows = playerRows({ mode, seat, bottom, names, present, myName, labels });
  playersView.update(rows, {
    sideName: (side) => (side === "w" ? t("sideWhite") : t("sideBlack")),
    you: t("you"),
    online: t("playerHere"),
    away: t("playerAway"),
    namePlaceholder: t("yourName"),
  });
}

/** The player typed a name: it is kept in this browser and shown to the opponent. */
function rename(value: string): void {
  myName = keepName(value);
  room?.sendName(myName);
  render();
}

/** The game is over: mate or draw on the board, a fallen flag or a resignation. */
function finished(): boolean {
  return flagged !== null || resigned !== null || game.isGameOver();
}

/** The colour that has won off the board, for the PGN result. Mate and draw are read from the moves themselves. */
function winnerOffBoard(): Color | null {
  const loser = flagged ?? resigned;
  if (!loser) return null;
  return loser === "w" ? "b" : "w";
}

/** Two on one device: the side to move resigns. Online the server records it and tells both players. */
function resign(): void {
  if (!playable || finished()) return;
  if (mode === "online") {
    room?.sendResign();
    return;
  }
  resigned = mode === "local" ? game.turn() : seat;
  picked = null;
  clock?.stop(performance.now());
  render();
}

function noteMoves(count: number): void {
  if (moveCount >= 0 && count > moveCount) playMove();
  moveCount = count;
}

function afterMove(): void {
  status = statusOf(game);
  played = game.history();
  noteMoves(played.length);
  if (clock && !paused) {
    const now = performance.now();
    if (game.isGameOver()) clock.stop(now);
    else clock.switchTo(game.turn(), now);
  }
  render();
}

function canMove(square: Square): boolean {
  const piece = game.get(square);
  const side = mode === "local" ? game.turn() : seat;
  const connected = mode !== "online" || link === "open";
  return playable && connected && !paused && !finished() && game.turn() === side && !!piece && piece.color === side;
}

function isLegal(from: Square, to: Square): boolean {
  return game.moves({ square: from, verbose: true }).some((m) => m.to === to);
}

async function tryMove(from: Square, to: Square): Promise<void> {
  const promotes = game.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion);
  submit(from, to, promotes ? await askPromotion(game.turn()) : undefined);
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

function setupClock(): void {
  const seconds = Number(clockChoice.value());
  clock = seconds > 0 ? new GameClock(seconds * 1000) : null;
  clockView.attach(clock);
}

function onFlag(side: Color): void {
  // Online the server keeps the real clock: the page only asks it to check, and the result comes back with the state.
  if (mode === "online") return room?.sendFlag();
  flagged = side;
  clock?.stop(performance.now());
  render();
}

function togglePause(): void {
  if (!clock || !playable || finished() || mode === "online") return;
  const now = performance.now();
  paused = !paused;
  if (paused) {
    clock.stop(now);
  } else {
    clock.start(game.turn(), now);
    void computerReply();
  }
  render();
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
  link = "open";
  opponentAway = false;
  watching = false;
  paused = false;
  flagged = null;
  resigned = null;
  resignButton.reset();
  drawShown = false;
  viewFlipped = false;
  clock = null;
  clockView.attach(null);
  menuNoteEl.textContent = "";
  menuEl.hidden = true;
  room?.close();
  room = null;
  roomId = "";
  names = { w: null, b: null };
  present = { w: false, b: false };
}

function onServerState(message: GameState): void {
  game = new Chess(message.fen);
  seat = message.seat ?? "w";
  playable = message.ready && message.seat !== null;
  status = message.status;
  played = message.history;
  last = message.last;
  resigned = message.resigned;
  flagged = message.flagged;
  names = message.names;
  present = message.present;
  syncClock(message);
  watching = message.ready && message.seat === null;
  opponentAway = playable && !message.present[seat === "w" ? "b" : "w"];
  picked = null;
  noteMoves(played.length);
  render();
  if (playable && !drawShown) {
    drawShown = true;
    void showDraw(seat);
  }
}

/** Shows the time of an online game as the server sent it; the clock box appears only for a game with a clock. */
function syncClock(message: GameState): void {
  if (!message.clock) {
    if (clock) clockView.attach(null);
    clock = null;
    return;
  }
  if (!clock) {
    clock = new GameClock(0);
    clockView.attach(clock);
  }
  clock.set(message.clock.left, message.clock.running, performance.now());
}

function beginOnline(id: string): void {
  enterGame("online");
  roomId = id;
  game = new Chess();
  seat = "w";
  playable = false;
  status = "playing";
  location.hash = id;
  const connection = new RoomConnection(id, {
    onState: onServerState,
    onLink: onLinkChange,
    joinDetails: () => ({ time: Number(clockChoice.value()), name: myName }),
  });
  room = connection;
  submit = (from, to, promotion) => connection.sendMove(from, to, promotion);
  render();
}

function onLinkChange(state: LinkState): void {
  link = state;
  render();
  if (state === "offline") showMenu(t("offline"));
}

async function computerReply(): Promise<void> {
  if (mode !== "computer" || finished() || game.turn() === seat || engineBusy || paused) return;
  const mine = session;
  engineBusy = true;
  try {
    const uci = await bestMove(
      game.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? "")),
      levelName(),
    );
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

function resetPosition(): void {
  history.replaceState(null, "", location.pathname + location.search);
  game = new Chess();
  playable = true;
  status = "playing";
}

async function beginComputer(): Promise<void> {
  enterGame("computer");
  resetPosition();
  const choice = sideChoice.value();
  seat = choice === "draw" ? (Math.random() < 0.5 ? "w" : "b") : choice === "b" ? "b" : "w";
  setupClock();
  submit = (from, to, promotion) => {
    game.move({ from, to, promotion });
    last = { from, to };
    afterMove();
    void computerReply();
  };
  render();
  const mine = session;
  if (choice === "draw") await showDraw(seat);
  if (mine !== session) return;
  clock?.start("w", performance.now());
  void computerReply();
}

function beginLocal(): void {
  enterGame("local");
  resetPosition();
  seat = "w";
  setupClock();
  clock?.start("w", performance.now());
  submit = (from, to, promotion) => {
    game.move({ from, to, promotion });
    last = { from, to };
    afterMove();
  };
  render();
}

/** Takes back the player's last move together with the computer's answer to it. */
function undoMove(): void {
  const floor = seat === "b" ? 1 : 0;
  if (mode !== "computer" || engineBusy || flagged || resigned || game.history().length <= floor) return;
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
  if (clock && !paused) clock.switchTo(game.turn(), performance.now());
  render();
}

function showMenu(note = ""): void {
  menuNoteEl.textContent = note;
  continueEl.hidden = !started;
  menuEl.hidden = false;
}

function setLanguage(lang: Lang): void {
  applyLanguage(lang);
  resignButton.reset();
  document.querySelectorAll<HTMLAnchorElement>("a[data-bug]").forEach((link) => {
    link.href = `https://krinkerlabs.com/${lang}/contact/?topic=chess`;
  });
  langSelect.refresh();
  levelSelect.refresh();
  render();
}

async function sendInvitation(): Promise<void> {
  const result = await sendInvite(location.href, t("inviteTitle"), browserInviteTools());
  if (result === "cancelled") return;
  copyLinkEl.textContent = t(result === "shared" ? "inviteSent" : "inviteCopied");
  setTimeout(() => (copyLinkEl.textContent = t("copyLink")), INVITE_NOTE_MS);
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
movesEl.style.setProperty("--rows", String(MOVE_ROWS));
langEl.addEventListener("change", () => isLang(langEl.value) && setLanguage(langEl.value));
byId("play-online").addEventListener("click", () => beginOnline(newRoomId()));
byId("play-computer").addEventListener("click", () => void beginComputer());
byId("play-local").addEventListener("click", beginLocal);
continueEl.addEventListener("click", () => (menuEl.hidden = true));
byId("b-menu").addEventListener("click", () => showMenu());
byId("new-game").addEventListener("click", () => showMenu());
byId("b-sound").addEventListener("click", (event) => {
  (event.currentTarget as HTMLElement).style.opacity = toggleSound() ? "1" : "0.45";
});
undoEl.addEventListener("click", undoMove);
copyLinkEl.addEventListener("click", () => void sendInvitation());
copyPgnEl.addEventListener("click", () => copyText(copyPgnEl, pgnOf(played, resultOf(winnerOffBoard())), "copyPgn"));
boardEl.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !picked) return;
  picked = null;
  render();
});
enableDrag(boardEl, {
  canDrag: canMove,
  onGrab: (square) => {
    picked = square;
    render();
  },
  onTap: onPick,
  onDrop,
});

setTheme(themeChoice.value());
const lang = initialLanguage();
langEl.value = lang;
setLanguage(lang);
startLens(byId<HTMLCanvasElement>("lens-canvas"));
/** An invitation link pasted into a tab where the game is already open changes only the part after #: open that game. */
function openInvitedGame(): void {
  const invited = location.hash.slice(1);
  if (invited && invited !== roomId) beginOnline(invited);
}

addEventListener("hashchange", openInvitedGame);
openInvitedGame();
