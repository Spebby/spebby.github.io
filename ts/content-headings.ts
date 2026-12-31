const HEADING_SELECTOR = "h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]";

function addHeadingLink(heading: HTMLHeadingElement): void {
  const fragment = `#${encodeURIComponent(heading.id)}`;
  const existing = Array.from(
    heading.querySelectorAll<HTMLAnchorElement>(":scope > a[href]"),
  ).find((link) => new URL(link.href, window.location.href).hash === fragment);
  const anchor = existing ?? document.createElement("a");
  const label =
    Array.from(heading.childNodes)
      .filter((node) => node !== existing)
      .map((node) => node.textContent ?? "")
      .join("")
      .trim() || "section";

  anchor.className = "content-heading-anchor";
  anchor.href = fragment;
  anchor.setAttribute("aria-label", `Link to section: ${label}`);
  anchor.title = "Link to section";
  anchor.textContent = "";
  heading.append(anchor);
}

export function initContentHeadings(): void {
  const bodies = document.querySelectorAll<HTMLElement>(
    ".content-article .content-body",
  );

  for (const body of bodies) {
    for (const heading of body.querySelectorAll<HTMLHeadingElement>(
      HEADING_SELECTOR,
    )) {
      addHeadingLink(heading);
    }
  }
}
