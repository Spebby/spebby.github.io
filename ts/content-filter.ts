type FilterKind = "tags" | "categories";

interface FilterTerm {
  kind: FilterKind;
  value: string;
}

const FILTER_KINDS: FilterKind[] = ["tags", "categories"];

function normalizeTerm(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function getCardTerms(card: HTMLElement, kind: FilterKind): string[] {
  return Array.from(
    card.querySelectorAll<HTMLElement>(
      `[data-content-filter-term][data-content-filter-kind="${kind}"]`,
    ),
  )
    .map((element) => normalizeTerm(element.dataset.contentFilterValue ?? ""))
    .filter(Boolean);
}

function collectTerms(cards: HTMLElement[], kind: FilterKind): Map<string, string> {
  const terms = new Map<string, string>();

  for (const card of cards) {
    for (const element of Array.from(
      card.querySelectorAll<HTMLElement>(
        `[data-content-filter-term][data-content-filter-kind="${kind}"]`,
      ),
    )) {
      const label = element.dataset.contentFilterValue?.trim() ?? "";
      const value = normalizeTerm(label);
      if (value && !terms.has(value)) terms.set(value, label);
    }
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
    const label = document.createElement("label");
    label.className = "content-filter-option";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = kind;
    input.value = value;
    input.dataset.contentFilterOption = "";
    input.dataset.contentFilterKind = kind;

    const text = document.createElement("span");
    text.textContent = labelText;
    label.append(input, text);
    fragment.append(label);
  }

  container.replaceChildren(fragment);
  group.hidden = terms.size === 0;
}

function selectedFilterTerms(root: HTMLElement): FilterTerm[] {
  return Array.from(
    root.querySelectorAll<HTMLInputElement>("[data-content-filter-option]:checked"),
  ).flatMap((input) => {
    const kind = input.dataset.contentFilterKind;
    if (kind !== "tags" && kind !== "categories") return [];
    return [{ kind, value: input.value }];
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
  for (const input of Array.from(
    root.querySelectorAll<HTMLInputElement>("[data-content-filter-option]"),
  )) {
    const kind = input.dataset.contentFilterKind;
    if (kind !== "tags" && kind !== "categories") continue;
    input.checked = wanted.get(kind)?.has(input.value) ?? false;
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
  const root = document.querySelector<HTMLElement>("[data-content-filters]");
  const list = document.querySelector<HTMLElement>("[data-content-filter-list]");
  const search = root?.querySelector<HTMLInputElement>("[data-content-filter-search]");
  const summary = root?.querySelector<HTMLElement>("[data-content-filter-summary]");
  const clear = root?.querySelector<HTMLButtonElement>("[data-content-filter-clear]");
  const count = root?.querySelector<HTMLOutputElement>("[data-content-filter-count]");
  const empty = document.querySelector<HTMLElement>("[data-content-filter-empty]");

  if (!root || !list || !search) return;

  const query = search.value.trim().toLocaleLowerCase();
  const selected = selectedFilterTerms(root);
  const selectedByKind = new Map<FilterKind, Set<string>>(
    FILTER_KINDS.map((kind) => [
      kind,
      new Set(selected.filter((term) => term.kind === kind).map((term) => term.value)),
    ]),
  );
  const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-content-filter-card]"));
  let visible = 0;

  for (const card of cards) {
    const title = card.dataset.contentFilterTitle ?? "";
    const description = card.dataset.contentFilterDescription ?? "";
    const tagTerms = getCardTerms(card, "tags");
    const categoryTerms = getCardTerms(card, "categories");
    const searchable =
      `${title} ${description} ${tagTerms.join(" ")} ${categoryTerms.join(" ")}`.toLocaleLowerCase();
    const matches =
      (!query || searchable.includes(query)) &&
      [...(selectedByKind.get("tags") ?? [])].every((tag) => tagTerms.includes(tag)) &&
      [...(selectedByKind.get("categories") ?? [])].every((category) =>
        categoryTerms.includes(category),
      );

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
  const root = document.querySelector<HTMLElement>("[data-content-filters]");
  const list = document.querySelector<HTMLElement>("[data-content-filter-list]");
  const menu = root?.querySelector<HTMLElement>("[data-content-filter-menu]");
  if (!root || !list || !menu) return;

  const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-content-filter-card]"));
  for (const kind of FILTER_KINDS) {
    appendFilterOptions(root, kind, collectTerms(cards, kind));
  }

  const hasOptions = FILTER_KINDS.some(
    (kind) => root.querySelectorAll(`[data-content-filter-options="${kind}"] input`).length > 0,
  );
  menu.hidden = !hasOptions;

  applyUrlFilters(root);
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
  if ((event.target as Element | null)?.matches("[data-content-filter-option]")) {
    const root = document.querySelector<HTMLElement>("[data-content-filters]");
    if (!root) return;
    updateFilterUrl(root);
    filterContent();
  }
});

document.addEventListener("click", (event: MouseEvent) => {
  const target = event.target as Element | null;
  if (!target?.closest("[data-content-filter-clear]")) return;

  const root = document.querySelector<HTMLElement>("[data-content-filters]");
  if (!root) return;

  for (const input of Array.from(
    root.querySelectorAll<HTMLInputElement>("[data-content-filter-option]"),
  )) {
    input.checked = false;
  }
  updateFilterUrl(root);
  filterContent();
});

window.addEventListener("popstate", () => {
  const root = document.querySelector<HTMLElement>("[data-content-filters]");
  if (!root) return;
  applyUrlFilters(root);
  filterContent();
});
