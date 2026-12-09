/** Shows or hides the "-- more --" indicator at the bottom of scrollable panes. */

function updateIndicator(pane: Element): void {
  const indicator = pane.querySelector(":scope > .more-indicator");
  if (!indicator) return;

  const overflowing = pane.scrollHeight > pane.clientHeight + 1;
  const atBottom = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2;

  indicator.classList.toggle("visible", overflowing && !atBottom);
}

/** Scrolls a pane back to the top and refreshes its indicator. */
export function updateScrollpane(pane: Element): void {
  pane.scrollTop = 0;
  updateIndicator(pane);
}

const initialized = new WeakSet<Element>();
let observer: ResizeObserver | null = null;
let listenersInstalled = false;

function updateAll(): void {
  for (const pane of document.querySelectorAll(".scrollpane"))
    updateIndicator(pane);
}

export function initScrollIndicators(): void {
  if (!listenersInstalled) {
    window.addEventListener("resize", updateAll, { passive: true });
    document.addEventListener("turbo:before-render", () =>
      observer?.disconnect(),
    );
    listenersInstalled = true;
  }

  if (!observer) {
    observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const pane = entry.target.closest(".scrollpane");
        if (pane) updateIndicator(pane);
      }
    });
  }

  for (const pane of document.querySelectorAll(".scrollpane")) {
    if (!initialized.has(pane)) {
      pane.addEventListener("scroll", () => updateIndicator(pane), {
        passive: true,
      });
      initialized.add(pane);
    }
    for (const child of Array.from(pane.children)) observer.observe(child);
    updateIndicator(pane);
  }
}
