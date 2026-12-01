export interface SiteSelect {
  refresh(): void;
}

/** A dropdown in the style of krinkerlabs.com on top of a native select, which stays the source of the value. */
export function enhanceSelect(native: HTMLSelectElement): SiteSelect {
  const root = document.createElement("div");
  root.className = "site-select";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "select-button";
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  const label = document.createElement("span");
  const arrow = document.createElement("span");
  arrow.className = "select-arrow";
  button.append(label, arrow);
  const list = document.createElement("ul");
  list.className = "select-list";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  root.append(button, list);
  native.hidden = true;
  native.after(root);
  let active = 0;

  function refresh(): void {
    label.textContent = native.selectedOptions[0]?.textContent ?? "";
    list.replaceChildren(
      ...Array.from(native.options).map((option, index) => {
        const item = document.createElement("li");
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(option.selected));
        item.textContent = option.textContent;
        item.classList.toggle("is-active", index === active);
        item.addEventListener("pointerdown", (event) => {
          event.preventDefault();
          choose(index);
        });
        return item;
      }),
    );
  }

  function setOpen(open: boolean): void {
    list.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) {
      active = native.selectedIndex;
      refresh();
    }
  }

  function choose(index: number): void {
    native.selectedIndex = index;
    native.dispatchEvent(new Event("change"));
    setOpen(false);
    refresh();
  }

  button.addEventListener("click", () => setOpen(list.hidden));
  button.addEventListener("keydown", (event) => {
    const count = native.options.length;
    if (event.key === "Escape") {
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) {
        setOpen(true);
      } else {
        active = (active + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
        refresh();
      }
    } else if (event.key === "Enter" && !list.hidden) {
      event.preventDefault();
      choose(active);
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target as Node)) setOpen(false);
  });
  refresh();
  return { refresh };
}
