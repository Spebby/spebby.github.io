import { el } from "./util";

type FilterKind = "tags" | "categories";

interface FilterTerm {
  kind: FilterKind;
  value: string;
}

const FILTER_KINDS: FilterKind[] = ["tags", "categories"];

function normalizeTerm(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function isFilterKind(kind: string | undefined): kind is FilterKind {
  return kind === "tags" || kind === "categories";
}

function findRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-content-filters]");
}

function findCards(list: HTMLElement): HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>("[data-content-filter-card]"));
}

function findOptions(root: HTMLElement): HTMLInputElement[] {
  return Array.from(root.querySelectorAll<HTMLInputElement>("[data-content-filter-option]"));
}

/** A card's tags or categories, as displayed (trimmed, not lowercased). */
function getCardLabels(card: HTMLElement, kind: FilterKind): string[] {
  return Array.from(
    card.querySelectorAll<HTMLElement>(
      `[data-content-filter-term][data-content-filter-kind="${kind}"]`,
    ),
  )
    .map((element) => element.dataset.contentFilterValue?.trim() ?? "")
    .filter(Boolean);
}

/** Every distinct term across the cards: normalized value -> first label seen. */
function collectTerms(cards: HTMLElement[], kind: FilterKind): Map<string, string> {
  const terms = new Map<string, string>();

  for (const label of cards.flatMap((card) => getCardLabels(card, kind))) {
    const value = normalizeTerm(label);
    if (!terms.has(value)) terms.set(value, label);
  }

  return terms;
}

function appendFilterOptions(
  root: HTMLElement,
  kind: FilterKind,
  terms: Map<string, string>,
): void {
  const group = root.querySelector<HTMLElement>(`[data-content-filter-group="${kind}"]`);
  const container = root.querySelector<HTMLElement>(`[data-content-filter-options="${kind}"]`);
  if (!group || !container) return;

  const fragment = document.createDocumentFragment();
  for (const [value, labelText] of [...terms.entries()].sort((a, b) => a[1].localeCompare(b[1]))) {
    const label = el("label", "content-filter-option");
    const input = el("input");
    input.type = "checkbox";
    input.name = kind;
    input.value = value;
    input.dataset.contentFilterOption = "";
    input.dataset.contentFilterKind = kind;

    label.append(input, el("span", "", labelText));
    fragment.append(label);
  }

  container.replaceChildren(fragment);
  group.hidden = terms.size === 0;
}

function selectedFilterTerms(root: HTMLElement): FilterTerm[] {
  return findOptions(root).flatMap((input) => {
    const kind = input.dataset.contentFilterKind;
    return input.checked && isFilterKind(kind) ? [{ kind, value: input.value }] : [];
  });
}

function termsFromUrl(): Map<FilterKind, Set<string>> {
  const params = new URL(window.location.href).searchParams;
  return new Map(
    FILTER_KINDS.map((kind) => [
      kind,
      new Set(params.getAll(kind).map(normalizeTerm).filter(Boolean)),
    ]),
  );
}

function applyUrlFilters(root: HTMLElement): void {
  const wanted = termsFromUrl();
  for (const input of findOptions(root)) {
    const kind = input.dataset.contentFilterKind;
    if (isFilterKind(kind)) input.checked = wanted.get(kind)?.has(input.value) ?? false;
  }
}

function updateFilterUrl(root: HTMLElement): void {
  const url = new URL(window.location.href);
  for (const kind of FILTER_KINDS) url.searchParams.delete(kind);

  for (const term of selectedFilterTerms(root)) {
    url.searchParams.append(term.kind, term.value);
  }

  window.history.replaceState(window.history.state, "", url.toString());
}

function filterContent(): void {
  const root = findRoot();
  const list = document.querySelector<HTMLElement>("[data-content-filter-list]");
  const search = root?.querySelector<HTMLInputElement>("[data-content-filter-search]");
  const summary = root?.querySelector<HTMLElement>("[data-content-filter-summary]");
  const clear = root?.querySelector<HTMLButtonElement>("[data-content-filter-clear]");
  const count = root?.querySelector<HTMLOutputElement>("[data-content-filter-count]");
  const empty = document.querySelector<HTMLElement>("[data-content-filter-empty]");

  if (!root || !list || !search) return;

  const query = search.value.trim().toLocaleLowerCase();
  const selected = selectedFilterTerms(root);
  const cards = findCards(list);
  let visible = 0;

  for (const card of cards) {
    const title = card.dataset.contentFilterTitle ?? "";
    const description = card.dataset.contentFilterDescription ?? "";
    const terms: Record<FilterKind, string[]> = {
      tags: getCardLabels(card, "tags").map(normalizeTerm),
      categories: getCardLabels(card, "categories").map(normalizeTerm),
    };
    const searchable =
      `${title} ${description} ${terms.tags.join(" ")} ${terms.categories.join(" ")}`.toLocaleLowerCase();
    // Search text AND every checked term must match.
    const matches =
      (!query || searchable.includes(query)) &&
      selected.every((term) => terms[term.kind].includes(term.value));

    card.hidden = !matches;
    if (matches) visible++;
  }

  if (summary) {
    summary.textContent =
      selected.length === 0 ? "all tags & categories" : `${selected.length} selected`;
  }
  if (clear) clear.disabled = selected.length === 0;

  const label = root.dataset.contentFilterType ?? "items";
  if (count) count.textContent = `${visible} of ${cards.length} ${label}`;
  if (empty) empty.hidden = visible !== 0;
}

export function initContentFilters(): void {
  const root = findRoot();
  const list = document.querySelector<HTMLElement>("[data-content-filter-list]");
  const menu = root?.querySelector<HTMLElement>("[data-content-filter-menu]");
  if (!root || !list || !menu) return;

  const cards = findCards(list);
  for (const kind of FILTER_KINDS) {
    appendFilterOptions(root, kind, collectTerms(cards, kind));
  }

  const hasOptions = FILTER_KINDS.some(
    (kind) => root.querySelectorAll(`[data-content-filter-options="${kind}"] input`).length > 0,
  );
  menu.hidden = !hasOptions;

  applyUrlFilters(root);
  applyUrlSort(root);
  commitSelection(root);
}

/** Reorders the cards. Ties keep the curated (weight) order; undated cards go last. */
function sortContent(root: HTMLElement): void {
  const select = root.querySelector<HTMLSelectElement>("[data-content-sort]");
  const list = document.querySelector<HTMLElement>("[data-content-filter-list]");
  if (!select || !list) return;

  const cards = findCards(list);
  // Remember the server order before the first move; it survives Turbo snapshots.
  cards.forEach((card, index) => {
    card.dataset.contentSortIndex ??= String(index);
  });

  const direction = select.value === "newest" ? -1 : 1;
  cards.sort((a, b) => {
    const curated = Number(a.dataset.contentSortIndex) - Number(b.dataset.contentSortIndex);
    if (!select.value) return curated;
    const x = a.dataset.contentSortDate ?? "";
    const y = b.dataset.contentSortDate ?? "";
    if (!x || !y) return Number(!x) - Number(!y) || curated;
    return direction * x.localeCompare(y) || curated;
  });
  list.append(...cards);
}

/** Selects the order named by `?sort=` and applies it. */
function applyUrlSort(root: HTMLElement): void {
  const select = root.querySelector<HTMLSelectElement>("[data-content-sort]");
  if (!select) return;
  const wanted = new URL(window.location.href).searchParams.get("sort");
  select.value = wanted === "newest" || wanted === "oldest" ? wanted : "";
  sortContent(root);
}

/** Call after checkboxes change: syncs the URL, then re-filters. */
function commitSelection(root: HTMLElement): void {
  updateFilterUrl(root);
  filterContent();
}

// Delegated listeners survive Turbo body swaps and restored page snapshots.
document.addEventListener("input", (event: Event) => {
  if ((event.target as Element | null)?.matches("[data-content-filter-search]")) {
    filterContent();
  }
});

document.addEventListener("change", (event: Event) => {
  const select = event.target;
  if (select instanceof HTMLSelectElement && select.matches("[data-content-sort]")) {
    const root = findRoot();
    if (!root) return;
    const url = new URL(window.location.href);
    if (select.value) url.searchParams.set("sort", select.value);
    else url.searchParams.delete("sort");
    window.history.replaceState(window.history.state, "", url.toString());
    sortContent(root);
  }
  if ((event.target as Element | null)?.matches("[data-content-filter-option]")) {
    const root = findRoot();
    if (root) commitSelection(root);
  }
});

document.addEventListener("click", (event: MouseEvent) => {
  const target = event.target as Element | null;
  if (!target?.closest("[data-content-filter-clear]")) return;

  const root = findRoot();
  if (!root) return;

  for (const input of findOptions(root)) input.checked = false;
  commitSelection(root);
});

window.addEventListener("popstate", () => {
  const root = findRoot();
  if (!root) return;
  applyUrlFilters(root);
  applyUrlSort(root);
  filterContent();
});
