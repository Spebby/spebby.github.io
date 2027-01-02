/** Small helpers shared by the animation modules. */

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function pick<T>(items: readonly [T, ...T[]]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/**
 * Whether to use phone *behaviour* (fewer peekers, no critter). This is intentionally
 * separate from the CSS layout breakpoint, which is 820px (mobile.css, blog-media.css).
 * Between the two, a device gets the mobile layout with desktop behaviour.
 */
export function isMobile(): boolean {
  return window.matchMedia("(max-width: 720px)").matches;
}

/** createElement plus the two properties that are almost always set straight away. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
