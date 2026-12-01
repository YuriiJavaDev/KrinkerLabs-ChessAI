export interface Choice {
  value(): string;
  set(value: string): void;
}

/** A group of toggle buttons (data-value) of which exactly one is pressed. */
export function bindChoice(group: HTMLElement, initial: string, onChange?: (value: string) => void): Choice {
  let current = initial;
  const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button[data-value]"));
  const paint = (): void => buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.value === current)));
  for (const button of buttons) {
    button.addEventListener("click", () => {
      current = button.dataset.value ?? current;
      paint();
      onChange?.(current);
    });
  }
  paint();
  return {
    value: () => current,
    set(next) {
      current = next;
      paint();
    },
  };
}
