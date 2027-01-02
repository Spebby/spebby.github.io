/** Persisted settings store, and the ~/settings page UI. */

import { core } from "./core";
import { readStored, writeStored } from "./storage";
import { el } from "./util";

export interface SettingValues {
  transparency: number;
  blur: number;
  paused: boolean;
  timeScale: number;
  oilSize: number;
  hue: number;
  intensity: number;
  bands: number;
  critterOn: boolean;
  critterCount: number;
  peekerOn: boolean;
  peekerCount: number;
  shortcuts: boolean;
}

export type SettingKey = keyof SettingValues;

type KeysOfType<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T];
type BooleanKey = KeysOfType<SettingValues, boolean>;
type NumberKey = KeysOfType<SettingValues, number>;

const STORAGE_KEY = "tui-settings";
/** Blur radius when the "panel blur" slider is at 1. */
const MAX_BLUR_PX = 25;

const DEFAULTS: Readonly<SettingValues> = {
  transparency: 0.75,
  blur: 0.2,
  paused: core.reduceMotion,
  timeScale: 1,
  oilSize: 1,
  hue: 0,
  intensity: 1,
  bands: 1,
  critterOn: true,
  critterCount: 1,
  peekerOn: true,
  peekerCount: 3,
  shortcuts: true,
};

const KEYS = Object.keys(DEFAULTS) as SettingKey[];

const values: SettingValues = { ...DEFAULTS };

type Listener = {
  readonly keys: readonly SettingKey[];
  readonly fn: (key: SettingKey) => void;
};
const listeners: Listener[] = [];
let cleanupSettings: (() => void) | null = null;

function notify(key: SettingKey): void {
  for (const listener of listeners) {
    if (listener.keys.includes(key)) listener.fn(key);
  }
}

/** Take a stored value only if it has the same type as the default. */
function restoreKey<K extends SettingKey>(key: K, candidate: unknown): void {
  if (typeof candidate === typeof DEFAULTS[key])
    values[key] = candidate as SettingValues[K];
}

function loadSaved(): void {
  try {
    const saved: unknown = JSON.parse(readStored(STORAGE_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return;
    const record = saved as Record<string, unknown>;
    for (const key of KEYS) restoreKey(key, record[key]);
  } catch {
    // Unreadable JSON: keep the defaults.
  }
}

/* Value formatting, shared by the CSS variables and the slider read-outs. */
function percent(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function blurPx(v: number): string {
  return `${Math.round(v * MAX_BLUR_PX)}px`;
}

function multiplier(v: number): string {
  return `${v.toFixed(2)}x`;
}

/** Settings that act on globals rather than on one module. */
function applyGlobal(key: SettingKey): void {
  const root = document.documentElement.style;
  switch (key) {
    case "transparency":
      root.setProperty("--transparency", percent(values.transparency));
      break;
    case "blur":
      root.setProperty("--blur", blurPx(values.blur));
      break;
    case "paused":
      core.setPaused(values.paused);
      break;
    case "timeScale":
      core.setTimeScale(values.timeScale);
      break;
    default:
      break;
  }
}

function set<K extends SettingKey>(key: K, value: SettingValues[K]): void {
  if (values[key] === value) return;
  values[key] = value;
  applyGlobal(key);
  writeStored(STORAGE_KEY, JSON.stringify(values));
  notify(key);
}

function resetKey<K extends SettingKey>(key: K): void {
  set(key, DEFAULTS[key]);
}

function reset(): void {
  for (const key of KEYS) resetKey(key);
}

loadSaved();
for (const key of KEYS) applyGlobal(key);

export const settings = {
  get: <K extends SettingKey>(key: K): SettingValues[K] => values[key],
  set,
  reset,
  onChange: (
    keys: readonly SettingKey[],
    fn: (key: SettingKey) => void,
  ): (() => void) => {
    const listener = { keys, fn };
    listeners.push(listener);
    return () => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    };
  },
};

/* ---------------- UI ---------------- */

interface ToggleControl {
  readonly type: "toggle";
  readonly key: BooleanKey;
  readonly label: string;
  readonly enabledBy?: BooleanKey;
}

interface RangeControl {
  readonly type: "range";
  readonly key: NumberKey;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly format: (value: number) => string;
  readonly enabledBy?: BooleanKey;
}

type Control = ToggleControl | RangeControl;

interface Group {
  readonly title: string;
  readonly desktopOnly?: boolean;
  readonly controls: readonly Control[];
}

const SCHEMA: readonly Group[] = [
  {
    title: "panel",
    controls: [
      {
        type: "range",
        key: "transparency",
        label: "panel opacity",
        min: 0,
        max: 1,
        step: 0.01,
        format: percent,
      },
      {
        type: "range",
        key: "blur",
        label: "panel blur",
        min: 0,
        max: 1,
        step: 0.01,
        format: blurPx,
      },
    ],
  },
  {
    title: "time",
    controls: [
      { type: "toggle", key: "paused", label: "pause animations" },
      {
        type: "range",
        key: "timeScale",
        label: "time scale",
        min: 0.1,
        max: 3,
        step: 0.1,
        format: (v) => `${v.toFixed(1)}x`,
      },
    ],
  },
  {
    title: "shader",
    controls: [
      {
        type: "range",
        key: "oilSize",
        label: "oil size",
        min: 0.4,
        max: 2.5,
        step: 0.05,
        format: multiplier,
      },
      {
        type: "range",
        key: "hue",
        label: "hue shift",
        min: 0,
        max: 1,
        step: 0.01,
        format: (v) => `${Math.round(v * 360)}°`,
      },
      {
        type: "range",
        key: "intensity",
        label: "color intensity",
        min: 0,
        max: 1.6,
        step: 0.05,
        format: percent,
      },
      {
        type: "range",
        key: "bands",
        label: "color bands",
        min: 0.3,
        max: 3,
        step: 0.05,
        format: multiplier,
      },
    ],
  },
  {
    title: "keyboard",
    desktopOnly: true,
    controls: [{ type: "toggle", key: "shortcuts", label: "single-key shortcuts" }],
  },
  {
    title: "critters",
    desktopOnly: true,
    controls: [
      // The walking critter (sprites.ts) is not wired up, so its controls are not listed.
      { type: "toggle", key: "peekerOn", label: "peekers" },
      {
        type: "range",
        key: "peekerCount",
        label: "peeker count",
        min: 1,
        max: 20,
        step: 1,
        format: (v) => String(v),
        enabledBy: "peekerOn",
      },
    ],
  },
];

interface Row {
  readonly row: HTMLLabelElement;
  readonly input: HTMLInputElement;
  readonly output: HTMLSpanElement | null;
  readonly control: Control;
}

function buildRow(control: Control): Row {
  const row = el("label", `setting ${control.type}`);
  const name = el("span", "setting-label", control.label);
  const input = el("input");
  let output: HTMLSpanElement | null = null;

  if (control.type === "toggle") {
    input.type = "checkbox";
    const box = el("span", "box");
    input.addEventListener("change", () => set(control.key, input.checked));
    row.append(input, box, name);
  } else {
    input.type = "range";
    input.min = String(control.min);
    input.max = String(control.max);
    input.step = String(control.step);
    output = el("span", "setting-value");
    input.addEventListener("input", () =>
      set(control.key, Number.parseFloat(input.value)),
    );
    row.append(name, input, output);
  }

  return { row, input, output, control };
}

function refreshRow({ row, input, output, control }: Row): void {
  if (control.type === "toggle") {
    input.checked = values[control.key];
  } else {
    const value = values[control.key];
    if (Number.parseFloat(input.value) !== value) input.value = String(value);
    if (output) output.textContent = control.format(value);
  }
  const off = control.enabledBy !== undefined && !values[control.enabledBy];
  input.disabled = off;
  row.classList.toggle("disabled", off);
}

/** Releases the settings page's subscription before Turbo replaces its DOM. */
export function unmountSettings(): void {
  cleanupSettings?.();
  cleanupSettings = null;
}

/** Builds the settings controls into `root`. */
export function mountSettings(root: HTMLElement): void {
  unmountSettings();
  root.replaceChildren();

  const rows: Row[] = [];

  for (const group of SCHEMA) {
    const section = el(
      "section",
      `setting-group${group.desktopOnly ? " desktop-only" : ""}`,
    );
    section.appendChild(el("h2", "", group.title));

    for (const control of group.controls) {
      const row = buildRow(control);
      rows.push(row);
      section.appendChild(row.row);
    }
    root.appendChild(section);
  }

  const resetButton = el("button", "resetbtn", "reset to defaults");
  resetButton.type = "button";
  resetButton.addEventListener("click", reset);
  root.appendChild(resetButton);

  const refresh = (): void => {
    for (const row of rows) refreshRow(row);
  };
  cleanupSettings = settings.onChange(
    rows.map((row) => row.control.key),
    refresh,
  );
  refresh();

  window.dispatchEvent(new Event("resize"));
}
