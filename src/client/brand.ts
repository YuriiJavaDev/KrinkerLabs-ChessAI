function part(tag: string, className: string, text = ""): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

/** The product name in the style of the KrinkerLabs mark: LABS with a small TM, a dot, the product, then the BETA badge. */
export function brandMark(product: string): HTMLElement {
  const dot = part("i", "sub-brand-dot");
  dot.setAttribute("aria-hidden", "true");
  const mark = part("span", "sub-brand", "KRINKER");
  mark.append(part("span", "sub-brand-labs", "LABS"), part("span", "tm", "\u2122"), dot, part("span", "sub-brand-product", product));
  const line = part("span", "brand-line");
  line.append(mark, part("span", "beta-badge", "BETA"));
  return line;
}
