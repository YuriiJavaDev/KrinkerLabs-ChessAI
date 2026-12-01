export type Lang = "en" | "uk" | "he" | "ru";

const EN = {
  playOnline: "Play online",
  vsComputer: "Play the computer",
  continue: "Continue",
  home: "Back to krinkerlabs.com",
  bug: "Found a bug? Tell us",
  credits: "KrinkerLabs · free to play, all rights reserved",
  copyLink: "Copy invite link",
  copied: "Copied",
  sound: "Sound",
  menu: "Menu",
  waiting: "Waiting for an opponent",
  yourTurn: "Your move",
  opponentTurn: "Opponent's move",
  check: "Check",
  checkmate: "Checkmate",
  draw: "Draw",
};

export type Key = keyof typeof EN;
export type StatusKey = "waiting" | "yourTurn" | "opponentTurn" | "check" | "checkmate" | "draw";

const TEXT: Record<Lang, Record<Key, string>> = {
  en: EN,
  uk: {
    playOnline: "Грати онлайн",
    vsComputer: "Грати з комп'ютером",
    continue: "Продовжити",
    home: "На krinkerlabs.com",
    bug: "Знайшли помилку? Напишіть",
    credits: "KrinkerLabs · безкоштовна гра, всі права захищено",
    copyLink: "Копіювати запрошення",
    copied: "Скопійовано",
    sound: "Звук",
    menu: "Меню",
    waiting: "Очікуємо суперника",
    yourTurn: "Ваш хід",
    opponentTurn: "Хід суперника",
    check: "Шах",
    checkmate: "Мат",
    draw: "Нічия",
  },
  he: {
    playOnline: "משחק מקוון",
    vsComputer: "לשחק נגד המחשב",
    continue: "המשך",
    home: "חזרה ל-krinkerlabs.com",
    bug: "מצאתם באג? כתבו לנו",
    credits: "KrinkerLabs · משחק חינמי, כל הזכויות שמורות",
    copyLink: "העתקת קישור הזמנה",
    copied: "הועתק",
    sound: "צליל",
    menu: "תפריט",
    waiting: "ממתין ליריב",
    yourTurn: "התור שלך",
    opponentTurn: "תור היריב",
    check: "שח",
    checkmate: "מט",
    draw: "תיקו",
  },
  ru: {
    playOnline: "Играть онлайн",
    vsComputer: "Играть с компьютером",
    continue: "Продолжить",
    home: "На krinkerlabs.com",
    bug: "Нашли ошибку? Напишите",
    credits: "KrinkerLabs · бесплатная игра, все права защищены",
    copyLink: "Скопировать приглашение",
    copied: "Скопировано",
    sound: "Звук",
    menu: "Меню",
    waiting: "Ждём соперника",
    yourTurn: "Ваш ход",
    opponentTurn: "Ход соперника",
    check: "Шах",
    checkmate: "Мат",
    draw: "Ничья",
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
