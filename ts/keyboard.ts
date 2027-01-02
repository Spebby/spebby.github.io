/** Single-key shortcuts. Can be switched off in ~/settings. */

import { core } from "./core";
import { closeFind, isFinding, openFind, stepFind } from "./find";
import { openLauncher } from "./launcher";
import { settings } from "./settings";
import { el } from "./util";

const SCROLL_STEP_PX = 90;

const HELP: readonly (readonly [string, string])[] = [
  ["1-7", "switch tab"],
  ["j / k", "scroll down / up"],
  ["/", "find in page (filters projects and blog)"],
  ["n / N", "next / previous match"],
  [": or ctrl+k", "launcher: open anything"],
  ["t", "next theme"],
  ["?", "show or hide this list"],
  ["esc", "close, or leave search"],
];

function buildHelp(): HTMLDialogElement {
  const dialog = el("dialog", "tui-dialog keys-help");
  const list = el("dl");
  for (const [key, action] of HELP) list.append(el("dt", "", key), el("dd", "", action));

  const close = el("button", "resetbtn", "close");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());

  dialog.append(el("h2", "", "keyboard shortcuts"), list, close);
  // Removed on close so Turbo never snapshots it.
  dialog.addEventListener("close", () => dialog.remove());
  return dialog;
}

function toggleHelp(): void {
  const open = document.querySelector<HTMLDialogElement>(".keys-help");
  if (open) {
    open.close();
    return;
  }
  const dialog = buildHelp();
  document.body.append(dialog);
  dialog.showModal();
}

function scrollPage(distance: number): void {
  document.querySelector(".content .scrollpane")?.scrollBy({
    top: distance,
    behavior: core.reduceMotion ? "auto" : "smooth",
  });
}

/** Runs the shortcut for `key`; false if there is none. */
function run(key: string): boolean {
  if (key === "?") {
    toggleHelp();
    return true;
  }
  // Another dialog (help or the image viewer) owns the keyboard.
  if (document.querySelector("dialog[open]")) return false;

  if (/^[1-9]$/.test(key)) {
    const tab = document.querySelectorAll<HTMLAnchorElement>(".tabs a[data-nav]")[Number(key) - 1];
    tab?.click();
    return Boolean(tab);
  }

  switch (key) {
    case "j":
      scrollPage(SCROLL_STEP_PX);
      return true;
    case "k":
      scrollPage(-SCROLL_STEP_PX);
      return true;
    case "t":
      document.getElementById("themeBtn")?.click();
      return true;
    case "/":
      return openFind();
    case ":":
      openLauncher();
      return true;
    case "n":
      return stepFind(1);
    case "N":
      return stepFind(-1);
    case "Escape": {
      const finding = isFinding();
      closeFind();
      return finding;
    }
    default:
      return false;
  }
}

export function initKeyboard(): void {
  // The page is about to be cached and replaced; drop matches that point into it.
  document.addEventListener("turbo:before-cache", closeFind);

  document.addEventListener("keydown", (event: KeyboardEvent) => {
    // A modified shortcut, so it works even with single-key shortcuts switched off.
    if ((event.ctrlKey || event.metaKey) && event.key === "k") {
      event.preventDefault();
      openLauncher();
      return;
    }
    if (!settings.get("shortcuts")) return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    const target = event.target as HTMLElement;
    if (target.matches("input:not([type=checkbox], [type=range]), textarea, select")) {
      if (event.key === "Escape") target.blur();
      return;
    }
    if (target.isContentEditable) return;

    if (run(event.key)) event.preventDefault();
  });

  // The status bar buttons work even with shortcuts switched off.
  document.addEventListener("click", (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (target?.closest("[data-keys-help]")) toggleHelp();
    if (target?.closest("[data-launcher-open]")) openLauncher();
  });
}
