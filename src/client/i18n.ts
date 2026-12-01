export type Lang = "en" | "uk" | "he" | "ru";

const EN = {
  playOnline: "Play online",
  vsComputer: "Play the computer",
  level: "Computer level",
  levelEasy: "Easy",
  levelMedium: "Medium",
  levelStrong: "Strong",
  continue: "Continue",
  home: "Back to krinkerlabs.com",
  bug: "Found a bug? Tell us",
  noteBeta: "A free game by KrinkerLabs. Beta version: the game is still being tested, so things may change.",
  noteRights: "© 2026 Yurii Pavlenko. Free to play; copying, selling and republishing are not allowed.",
  noteTrademark: "KrinkerLabs™ is a trademark of Yurii Pavlenko.",
  copyLink: "Copy invite link",
  copyPgn: "Copy PGN",
  undo: "Undo move",
  copied: "Copied",
  sound: "Sound",
  menu: "Menu",
  promote: "Promote to",
  waiting: "Waiting for an opponent",
  yourTurn: "Your move",
  opponentTurn: "Opponent's move",
  check: "Check",
  checkmate: "Checkmate",
  won: "Checkmate, you win",
  lost: "Checkmate, you lose",
  draw: "Draw",
  engineError: "The computer is unavailable",
};

export type Key = keyof typeof EN;
export type StatusKey = "waiting" | "yourTurn" | "opponentTurn" | "check" | "checkmate" | "won" | "lost" | "draw" | "engineError";

const TEXT: Record<Lang, Record<Key, string>> = {
  en: EN,
  uk: {
    playOnline: "Грати онлайн",
    vsComputer: "Грати з комп'ютером",
    level: "Рівень комп'ютера",
    levelEasy: "Легкий",
    levelMedium: "Середній",
    levelStrong: "Сильний",
    continue: "Продовжити",
    home: "На krinkerlabs.com",
    bug: "Знайшли помилку? Напишіть",
    noteBeta: "Безкоштовна гра від KrinkerLabs. Бета-версія: гра ще тестується, тому щось може змінюватися.",
    noteRights: "© 2026 Yurii Pavlenko. Грати безкоштовно; копіювання, продаж і повторна публікація заборонені.",
    noteTrademark: "KrinkerLabs™ є торговою маркою Yurii Pavlenko.",
    copyLink: "Копіювати запрошення",
    copyPgn: "Копіювати PGN",
    undo: "Скасувати хід",
    copied: "Скопійовано",
    sound: "Звук",
    menu: "Меню",
    promote: "Перетворити на",
    waiting: "Очікуємо суперника",
    yourTurn: "Ваш хід",
    opponentTurn: "Хід суперника",
    check: "Шах",
    checkmate: "Мат",
    won: "Мат, ви перемогли",
    lost: "Мат, ви програли",
    draw: "Нічия",
    engineError: "Комп'ютер недоступний",
  },
  he: {
    playOnline: "משחק מקוון",
    vsComputer: "לשחק נגד המחשב",
    level: "רמת המחשב",
    levelEasy: "קל",
    levelMedium: "בינוני",
    levelStrong: "חזק",
    continue: "המשך",
    home: "חזרה ל-krinkerlabs.com",
    bug: "מצאתם באג? כתבו לנו",
    noteBeta: "משחק חינמי של KrinkerLabs. גרסת בטא: המשחק עדיין נבדק, ולכן ייתכנו שינויים.",
    noteRights: "© 2026 Yurii Pavlenko. חינם למשחק; העתקה, מכירה ופרסום מחדש אסורים.",
    noteTrademark: "KrinkerLabs™ הוא סימן מסחרי של Yurii Pavlenko.",
    copyLink: "העתקת קישור הזמנה",
    copyPgn: "העתקת PGN",
    undo: "ביטול מהלך",
    copied: "הועתק",
    sound: "צליל",
    menu: "תפריט",
    promote: "קידום ל",
    waiting: "ממתין ליריב",
    yourTurn: "התור שלך",
    opponentTurn: "תור היריב",
    check: "שח",
    checkmate: "מט",
    won: "מט, ניצחתם",
    lost: "מט, הפסדתם",
    draw: "תיקו",
    engineError: "המחשב אינו זמין",
  },
  ru: {
    playOnline: "Играть онлайн",
    vsComputer: "Играть с компьютером",
    level: "Уровень компьютера",
    levelEasy: "Лёгкий",
    levelMedium: "Средний",
    levelStrong: "Сильный",
    continue: "Продолжить",
    home: "На krinkerlabs.com",
    bug: "Нашли ошибку? Напишите",
    noteBeta: "Бесплатная игра от KrinkerLabs. Бета-версия: игра ещё тестируется, поэтому что-то может меняться.",
    noteRights: "© 2026 Yurii Pavlenko. Играть бесплатно; копирование, продажа и повторная публикация запрещены.",
    noteTrademark: "KrinkerLabs™ является товарным знаком Yurii Pavlenko.",
    copyLink: "Скопировать приглашение",
    copyPgn: "Копировать PGN",
    undo: "Отменить ход",
    copied: "Скопировано",
    sound: "Звук",
    menu: "Меню",
    promote: "Превратить в",
    waiting: "Ждём соперника",
    yourTurn: "Ваш ход",
    opponentTurn: "Ход соперника",
    check: "Шах",
    checkmate: "Мат",
    won: "Мат, вы победили",
    lost: "Мат, вы проиграли",
    draw: "Ничья",
    engineError: "Компьютер недоступен",
  },
};

const RTL_LANGS: ReadonlySet<Lang> = new Set<Lang>(["he"]);
const STORAGE_KEY = "krinkerlabs.chess.lang";
let current: Lang = "en";

export function isLang(value: string | null): value is Lang {
  return value !== null && value in TEXT;
}

export function initialLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage unavailable, English is the default */
  }
  return "en";
}

export function t(key: Key): string {
  return TEXT[current][key];
}

export function applyLanguage(lang: Lang): void {
  current = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = RTL_LANGS.has(lang) ? "rtl" : "ltr";
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n as Key);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-label]").forEach((el) => {
    const label = t(el.dataset.i18nLabel as Key);
    el.setAttribute("aria-label", label);
    el.title = label;
  });
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage unavailable, the choice is not remembered */
  }
}
