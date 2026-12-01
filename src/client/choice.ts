/** A group of toggle buttons (data-value) of which exactly one is pressed. Returns a reader of the current value. */
export function bindChoice(group: HTMLElement, initial: string, onChange?: (value: string) => void): () => string {
  let value = initial;
  const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button[data-value]"));
  const paint = (): void => buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.value === value)));
  for (const button of buttons) {
    button.addEventListener("click", () => {
      value = button.dataset.value ?? value;
      paint();
      onChange?.(value);
    });
  }
  paint();
  return () => value;
}
