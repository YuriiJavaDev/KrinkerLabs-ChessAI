function part(tag: string, className: string, text = ""): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** The product name in the style of the KrinkerLabs mark; the dot is drawn by CSS. */
export function brandMark(product: string): HTMLElement {
  const dot = part("i", "sub-brand-dot");
  dot.setAttribute("aria-hidden", "true");
  const mark = part("span", "sub-brand", "KRINKER");
  mark.append(part("span", "sub-brand-labs", "LABS"), dot, part("span", "sub-brand-product", product));
  return mark;
}
