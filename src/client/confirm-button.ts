/** How long the button waits for the second press before it goes back to its normal label. */
export const CONFIRM_WINDOW_MS = 4000;

/**
 * A button for an action that cannot be undone, such as resigning: the first press only asks
 * ("Sure? Press again"), the second press within CONFIRM_WINDOW_MS does it. No browser dialog is needed,
 * and a slip of the finger on a phone does not end the game.
 */
export class ConfirmButton {
  private armed = false;
  private timer = 0;

  constructor(
    private readonly el: HTMLButtonElement,
    private readonly labels: () => { normal: string; confirm: string },
    private readonly onConfirm: () => void,
  ) {
    el.addEventListener("click", () => this.press());
  }

  /** Back to the normal label, for example after a new game or a change of language. */
  reset(): void {
    clearTimeout(this.timer);
    this.armed = false;
    this.el.classList.remove("armed");
    this.el.textContent = this.labels().normal;
  }

  private press(): void {
    if (this.armed) {
      this.reset();
      this.onConfirm();
      return;
    }
    this.armed = true;
    this.el.classList.add("armed");
    this.el.textContent = this.labels().confirm;
    this.timer = window.setTimeout(() => this.reset(), CONFIRM_WINDOW_MS);
  }
}
