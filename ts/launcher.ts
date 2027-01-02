/** Searches everything addressable on the site and opens it. */

import { el } from "./util";

interface Entry {
  readonly title: string;
  readonly kind: string;
  readonly href: string;
  readonly haystack: string;
}

let index: Promise<Entry[]> | null = null;

async function fetchIndex(): Promise<Entry[]> {
  const response = await fetch(document.body.dataset.launcherUrl ?? "");
  if (!response.ok) throw new Error(`launcher index: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), "text/html");

  return Array.from(page.querySelectorAll<HTMLAnchorElement>("a[data-kind]"), (link) => {
    const title = link.textContent?.trim() ?? "";
    const kind = link.dataset.kind ?? "";
    return {
      title,
      kind,
      href: link.getAttribute("href") ?? "",
      haystack: `${title} ${kind} ${link.dataset.keywords ?? ""}`.toLowerCase(),
    };
  });
}

/** Whether the letters of `query` appear in order, e.g. "gbgn" in "gamba gun". */
function isSubsequence(query: string, text: string): boolean {
  let at = 0;
  for (const letter of query) {
    at = text.indexOf(letter, at) + 1;
    if (!at) return false;
  }
  return true;
}

/** Lower is better; Infinity means no match. */
function score(entry: Entry, query: string): number {
  const title = entry.title.toLowerCase();
  if (title.startsWith(query)) return 0;
  if (title.includes(query)) return 1;
  if (query.split(/\s+/).every((word) => entry.haystack.includes(word))) return 2;
  return isSubsequence(query.replaceAll(" ", ""), title) ? 3 : Number.POSITIVE_INFINITY;
}

function search(entries: readonly Entry[], query: string): Entry[] {
  const wanted = query.trim().toLowerCase();
  // With nothing typed, offer the tabs.
  if (!wanted) return entries.filter((entry) => entry.kind === "tab");
  return entries
    .map((entry) => ({ entry, rank: score(entry, wanted) }))
    .filter(({ rank }) => Number.isFinite(rank))
    .sort((a, b) => a.rank - b.rank)
    .map(({ entry }) => entry);
}

function resultLink(entry: Entry): HTMLAnchorElement {
  const link = el("a", "launcher-result");
  link.href = entry.href;
  if (new URL(link.href).origin !== window.location.origin) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  link.append(el("span", "", entry.title), el("span", "launcher-kind", entry.kind));
  return link;
}

export function openLauncher(): void {
  if (document.querySelector("dialog[open]")) return;

  const dialog = el("dialog", "tui-dialog launcher");
  const input = el("input", "launcher-input");
  input.type = "text";
  input.placeholder = "search the site…";
  input.setAttribute("aria-label", "Search the site");
  input.autocomplete = "off";
  const results = el("div", "launcher-results");
  results.append(el("p", "launcher-empty", "loading…"));
  dialog.append(input, results);

  let entries: Entry[] = [];
  let links: HTMLAnchorElement[] = [];
  let selected = 0;

  function select(next: number): void {
    links[selected]?.classList.remove("selected");
    selected = (next + links.length) % links.length || 0;
    links[selected]?.classList.add("selected");
    links[selected]?.scrollIntoView({ block: "nearest" });
  }

  function render(): void {
    links = search(entries, input.value).map(resultLink);
    results.replaceChildren(...links);
    if (!links.length) results.append(el("p", "launcher-empty", "no matches"));
    selected = 0;
    select(0);
  }

  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    const down = event.key === "ArrowDown" || (event.ctrlKey && event.key === "n");
    const up = event.key === "ArrowUp" || (event.ctrlKey && event.key === "p");
    if (down || up) select(selected + (down ? 1 : -1));
    else if (event.key === "Enter") links[selected]?.click();
    else return;
    event.preventDefault();
  });
  // A click on a result, or on the backdrop, closes. Turbo handles the link itself.
  dialog.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target === dialog || target.closest("a")) setTimeout(() => dialog.close());
  });
  dialog.addEventListener("close", () => dialog.remove());

  document.body.append(dialog);
  dialog.showModal();

  index ??= fetchIndex();
  index.then(
    (loaded) => {
      entries = loaded;
      render();
    },
    () => {
      index = null; // Try again next time.
      results.replaceChildren(el("p", "launcher-empty", "could not load the index"));
    },
  );
}
