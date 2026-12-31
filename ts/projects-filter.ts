function getProjectTaxonomies(card: HTMLElement): string[] {
  return Array.from(card.querySelectorAll<HTMLElement>("[data-project-taxonomy]"))
    .map((element) => element.dataset.projectTaxonomy ?? "")
    .filter(Boolean);
}

function getProjectTags(card: HTMLElement): string[] {
  return Array.from(card.querySelectorAll<HTMLElement>("[data-project-tag]"))
    .map((element) => element.dataset.projectTag ?? "")
    .filter(Boolean);
}

function filterProjects(): void {
  const root = document.querySelector<HTMLElement>("[data-project-filters]");
  const list = document.querySelector<HTMLElement>("[data-project-list]");
  const search = root?.querySelector<HTMLInputElement>("[data-project-search]");
  const tagSelect = root?.querySelector<HTMLSelectElement>("[data-project-tag]");
  const count = root?.querySelector<HTMLOutputElement>("[data-project-count]");
  const empty = document.querySelector<HTMLElement>("[data-project-empty]");

  if (!root || !list || !search || !tagSelect) return;

  const query = search.value.trim().toLocaleLowerCase();
  const selectedTag = tagSelect.value.toLocaleLowerCase();
  const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-project-card]"));
  let visible = 0;

  for (const card of cards) {
    const title = card.dataset.projectTitle ?? "";
    const description = card.dataset.projectDescription ?? "";
    const taxonomies = getProjectTaxonomies(card);
    const tags = getProjectTags(card);
    const searchable = `${title} ${description} ${taxonomies.join(" ")}`.toLocaleLowerCase();
    const matches =
      (!query || searchable.includes(query)) &&
      (!selectedTag || tags.some((tag) => tag.toLocaleLowerCase() === selectedTag));

    card.hidden = !matches;
    if (matches) visible++;
  }

  if (count) count.textContent = `${visible} of ${cards.length} projects`;
  if (empty) empty.hidden = visible !== 0;
}

export function initProjectFilters(): void {
  const root = document.querySelector<HTMLElement>("[data-project-filters]");
  const list = document.querySelector<HTMLElement>("[data-project-list]");
  const tagSelect = root?.querySelector<HTMLSelectElement>("[data-project-tag]");

  if (!root || !list || !tagSelect) return;

  const selectedTag = tagSelect.value;
  const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-project-card]"));
  const tags = new Map<string, string>();

  for (const card of cards) {
    for (const tag of getProjectTags(card)) {
      const key = tag.toLocaleLowerCase();
      if (!tags.has(key)) tags.set(key, tag);
    }
  }

  tagSelect.replaceChildren(new Option("All tags", ""));
  for (const [value, label] of [...tags.entries()].sort((a, b) => a[1].localeCompare(b[1]))) {
    tagSelect.add(new Option(label, value));
  }

  tagSelect.value = selectedTag;
  filterProjects();
}

// Delegated listeners survive Turbo body swaps and restored page snapshots.
document.addEventListener("input", (event: Event) => {
  if ((event.target as Element | null)?.matches("[data-project-search]")) {
    filterProjects();
  }
});

document.addEventListener("change", (event: Event) => {
  if ((event.target as Element | null)?.matches("[data-project-tag]")) {
    filterProjects();
  }
});
