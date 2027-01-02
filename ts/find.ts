/**
 * The "/" command line above the status bar, after Neovim. On listing pages it drives
 * the card filter; elsewhere it highlights matches in the page, stepped with n / N.
 */

import { el } from "./util";

let matches: Range[] = [];
let current = 0;

function highlight(name: string, ranges: Range[]): void {
  // CSS Custom Highlight API: marks text without changing the DOM.
  if (!("highlights" in CSS)) return;
  if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
  else CSS.highlights.delete(name);
}

/** Smartcase: a capital in the query makes the search case-sensitive. */
function findRanges(query: string): Range[] {
  const root = document.querySelector(".content .scrollpane");
  if (!root || !query) return [];
  const exact = query !== query.toLowerCase();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Range[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.checkVisibility()) continue;
    const raw = node.textContent ?? "";
    const text = exact ? raw : raw.toLowerCase();
    for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + query.length)) {
      const range = new Range();
      range.setStart(node, at);
      range.setEnd(node, at + query.length);
      found.push(range);
    }
  }
  return found;
}

function show(index: number): void {
  current = (index + matches.length) % matches.length || 0;
  const match = matches[current];
  highlight("find-current", match ? [match] : []);
  match?.startContainer.parentElement?.scrollIntoView({ block: "center" });

  const count = document.querySelector(".cmdline-count");
  const input = document.querySelector<HTMLInputElement>(".cmdline input");
  if (count) {
    count.textContent = match
      ? `${current + 1}/${matches.length}`
      : input?.value
        ? "pattern not found"
        : "";
  }
}

export function closeFind(): void {
  document.querySelector(".cmdline")?.remove();
  matches = [];
  highlight("find", []);
  highlight("find-current", []);
}

export function isFinding(): boolean {
  return document.querySelector(".cmdline") !== null;
}

/** n / N. */
export function stepFind(direction: 1 | -1): boolean {
  if (!matches.length) return false;
  show(current + direction);
  return true;
}

export function openFind(): boolean {
  const statusbar = document.getElementById("statusbar");
  if (!statusbar) return false;
  closeFind();

  const filter = document.querySelector<HTMLInputElement>("[data-content-filter-search]");
  const previous = filter?.value ?? "";

  const line = el("div", "cmdline");
  const input = el("input");
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", filter ? "Filter the list" : "Find in page");
  line.append(el("span", "", "/"), input, el("span", "cmdline-count"));
  statusbar.before(line);

  function applyFilter(value: string): void {
    if (!filter) return;
    filter.value = value;
    filter.dispatchEvent(new Event("input", { bubbles: true }));
  }

  input.addEventListener("input", () => {
    if (filter) {
      applyFilter(input.value);
      const count = line.querySelector(".cmdline-count");
      if (count) {
        count.textContent =
          document.querySelector("[data-content-filter-count]")?.textContent ?? "";
      }
      return;
    }
    matches = findRanges(input.value);
    highlight("find", matches);
    show(0);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      // Keep the result; for find-in-page the line stays so n / N have context.
      input.blur();
      if (filter) closeFind();
    } else if (event.key === "Escape") {
      applyFilter(previous);
      closeFind();
    } else return;
    event.preventDefault();
  });

  input.focus();
  return true;
}
