import "@hotwired/turbo";
import "./core";

import { initContentMedia } from "./content-media";
import { initContentHeadings } from "./content-headings";
import { initClock } from "./clock";
import { startPeekers } from "./peekers";
import { initContentFilters } from "./content-filter";
import { initScrollIndicators } from "./scroll-indicator";
import { initKeyboard } from "./keyboard";
import { mountSettings, unmountSettings } from "./settings";
import { startTerrain } from "./terrain";
import { initThemes } from "./themes";

function updateNavigation(): void {
  const path = window.location.pathname;

  for (const link of document.querySelectorAll<HTMLAnchorElement>(".tabs a[data-nav]")) {
    const target = new URL(link.href).pathname;
    const active = target === path || (target.endsWith("/blog/") && path.startsWith(target));
    link.classList.toggle("active", active);

    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function initPage(): void {
  updateNavigation();

  const missingPath = document.querySelector("[data-missing-path]");
  if (missingPath) missingPath.textContent = window.location.pathname;

  initScrollIndicators();
  initContentFilters();
  initContentMedia();
  initContentHeadings();

  const settingsRoot = document.getElementById("settingsRoot");
  if (settingsRoot) mountSettings(settingsRoot);

  // Turbo restores the body class from the fetched page, so we'll need to
  // remove the fallback present there so theres no visual glitches
  if (document.getElementById("terrain-bg")?.dataset.ready === "true") {
    document.body.classList.remove("shader-fallback");
  }
}

// These own persistent elements or global listeners. They must only start once.
void initThemes();
initClock();
startTerrain();
startPeekers();
initKeyboard();

// Page-specific UI is rebuilt after every Turbo visit, including the first load.
document.addEventListener("turbo:load", initPage);
document.addEventListener("turbo:before-render", unmountSettings);
