import { browser } from "$app/env";
import { app, uuid } from "../index.js";

/**
 * Gets the loading string of an element
 *
 * @param {string | SubmitEvent | MouseEvent | Event} prop
 * @returns {string}
 */
function getLoadingString(prop) {
  let string = "";

  if (typeof prop === "string") {
    string = prop;
  }

  if (prop instanceof SubmitEvent) {
    string = prop.submitter?.id || "";

    //if we did not find an ID, it might be on the parent.
    if (!string) {
      string = prop.submitter?.parentElement?.id || "";
    }
  }

  if (prop instanceof MouseEvent && prop.type === "click") {
    const target = prop?.target || prop?.currentTarget;
    const html_element = target ? /** @type {HTMLElement} */ (target) : null;

    if (html_element && html_element?.tagName === "BUTTON" && html_element?.id) {
      string = html_element.id;
    } else {
      string = html_element?.closest("button")?.id || "";
    }
  }

  return string;
}

/**
 * Showing a loading indicator by passing the ID of the element
 *
 * @param {string | SubmitEvent | MouseEvent | Event} prop
 */
export const showLoading = (prop) => {
  const string = getLoadingString(prop);

  if (!string) return;

  app.loading = [...app.loading, string];
};

/**
 * Hides a loading indicator by passing the ID of the element or all loading indicators
 *
 * @param {string | null | SubmitEvent | MouseEvent | Event} [prop]
 */
export const hideLoading = (prop) => {
  const string = prop ? getLoadingString(prop) : "";

  if (!string) {
    app.loading = [];
    return app.loading;
  }

  app.loading = app.loading.filter((l) => l !== string);
};

/**
 * @typedef {{
 *   type?: "success" | "warning" | "error" | "default";
 *   layout?: "top" | "bottom";
 *   durationMs?: number;
 *   caption?: string;
 *   action?: { label: string; onclick: () => void; hasTimeLeft?: boolean };
 *   tone?: "surface" | "frame";
 * }} ShowToastOptions
 */

/**
 * Shows a toast
 *
 * @param {string} text
 * @param {ShowToastOptions} [options] Default is `undefined`
 * @returns {void}
 */
export const showToast = (text, options) => {
  if (!text) return;

  const toast = {
    id: uuid(),
    text: text,
    caption: options?.caption || null,
    durationMs: options?.durationMs ?? 5000,
    type: options?.type || "default",
    layout: options?.layout === "bottom" ? "bottom" : "top",
    action: options?.action || null,
    tone: options?.tone ?? null
  };

  app.toasts = [toast, ...app.toasts];

  return;
};

/**
 * Hides a loading indicator by passing the ID of the element or all loading indicators
 *
 * @param {string | null} [string=null] Default is `null`
 */
export const hideToast = (string) => {
  if (!string) {
    app.toasts = [];
    return app.toasts;
  }

  app.toasts = app.toasts.filter((l) => l.id !== string);
};

/**
 * Shows a dropdown by passing the ID of the element
 *
 * @param {string} string
 */
export const showDropdown = (string) => {
  if (!string) return;

  app.dropdownId = string;
};

/**
 * Hides the active dropdown
 *
 * @param {string | undefined} [id=undefined] Default is `undefined`
 */
export const hideDropdown = (id) => {
  if (id && app.dropdownId !== id) {
    return;
  }

  app.dropdownId = null;
};

/**
 * Shows a modal by passing the ID of the element
 *
 * @param {string} string
 */
export const showModal = (string) => {
  if (!string) return;

  app.modalId = string;
};

/**
 * Hides the active modal
 *
 * @param {string | undefined} [id=undefined] Default is `undefined`
 */
export const hideModal = (id) => {
  if (id && app.modalId !== id) {
    return;
  }

  app.modalId = "";
};

/** @param {string} id */
export const toggleDropdown = (id) => {
  if (app.dropdownId === id) {
    hideDropdown(id);
  } else {
    showDropdown(id);
  }
};

/**
 * The available color themes. Each theme is a value-only override of the CSS variables in
 * `app.css`; the semantic names never change. `family` selects the central light or dark palette
 * base, decides whether the `.dark` class is applied, and drives the compatibility `app.darkMode`
 * state. The first light-family and first dark-family entries are the defaults used when following
 * the OS color scheme.
 *
 * @type {{ id: string; label: string; family: "light" | "dark" }[]}
 */
export const THEMES = [
  { id: "light", label: "Light", family: "light" },
  { id: "dark", label: "Dark", family: "dark" },
  { id: "dim", label: "Dim", family: "dark" },
  { id: "midnight", label: "Midnight", family: "dark" },
  { id: "paper", label: "Paper", family: "light" }
];

const THEME_KEY = "tg-theme";
const THEME_LIGHT_KEY = "tg-theme-light";
const THEME_DARK_KEY = "tg-theme-dark";
const DEFAULT_LIGHT_THEME = "light";
const DEFAULT_DARK_THEME = "dim";

/**
 * @param {string} id
 * @returns {boolean} Whether the theme belongs to the dark family
 */
function isDarkTheme(id) {
  return THEMES.find((theme) => theme.id === id)?.family === "dark";
}

/**
 * Resolves the concrete theme id to render from persisted state. When the stored value is "system"
 * (or nothing is stored), the OS color scheme maps to the user's chosen light/dark themes.
 *
 * @returns {string}
 */
export function resolveTheme() {
  if (!browser) return DEFAULT_DARK_THEME;

  const stored = localStorage.getItem(THEME_KEY);

  if (stored && stored !== "system" && THEMES.some((theme) => theme.id === stored)) {
    return stored;
  }

  const light = localStorage.getItem(THEME_LIGHT_KEY) || DEFAULT_LIGHT_THEME;
  const dark = localStorage.getItem(THEME_DARK_KEY) || DEFAULT_DARK_THEME;

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? dark : light;
}

/**
 * The persisted choice as a family: "system" when following the OS color scheme (or nothing is
 * stored), otherwise "light" or "dark" for the stored theme.
 *
 * @returns {string}
 */
export function readThemeFamily() {
  if (!browser) return "system";

  const stored = localStorage.getItem(THEME_KEY);

  return THEMES.find((theme) => theme.id === stored)?.family ?? "system";
}

/**
 * Applies a concrete theme id to the document + app state. Pure DOM writer — persistence lives in
 * `setTheme`. Sets `data-theme`, toggles `.dark` by family, and syncs the app store.
 *
 * @param {string} id A concrete theme id (not "system")
 * @returns {void}
 */
export function applyTheme(id) {
  if (!browser) return;

  const is_dark = isDarkTheme(id);

  document.documentElement.setAttribute("data-theme", id);
  document.documentElement.classList.toggle("dark", is_dark);
  app.theme = id;
  app.darkMode = is_dark;
}

/**
 * Selects a theme, persists it, and applies it. Pass "system" to follow the OS color scheme,
 * optionally choosing which theme each preference maps to.
 *
 * @param {string} id A theme id from THEMES, or "system"
 * @param {{ light?: string; dark?: string }} [system] When id === "system", the themes to use for
 *   the OS light/dark preference (persisted for later resolution)
 * @returns {void}
 */
export function setTheme(id, system) {
  if (!browser) return;

  if (id === "system") {
    if (system?.light) localStorage.setItem(THEME_LIGHT_KEY, system.light);
    if (system?.dark) localStorage.setItem(THEME_DARK_KEY, system.dark);

    localStorage.setItem(THEME_KEY, "system");
  } else {
    localStorage.setItem(THEME_KEY, id);
  }

  applyTheme(resolveTheme());
}

/**
 * Backward-compatible light/dark toggle. Routes through the theme system: an explicit mode selects
 * the canonical Light/Dark theme; with no argument it flips between the user's preferred light and
 * dark themes (falling back to Light/Dark), so a chosen dark variant like Dim is preserved when
 * toggling.
 *
 * @param {"light" | "dark" | undefined} [mode=undefined] Default is `undefined`
 * @returns {void}
 */
export const toggleDarkMode = (mode) => {
  if (!browser) return;

  if (mode === "light" || mode === "dark") {
    setTheme(mode);
    return;
  }

  const light = localStorage.getItem(THEME_LIGHT_KEY) || DEFAULT_LIGHT_THEME;
  const dark = localStorage.getItem(THEME_DARK_KEY) || DEFAULT_DARK_THEME;

  setTheme(app.darkMode ? light : dark);
};

/**
 * Type-sets are curated font pairings (a heading face + body face + mono face). A Look picks a
 * type-set rather than three independent fonts, because the pairing is what reads as designed.
 *
 * @type {Record<string, { label: string; sans: string; heading: string; mono: string }>}
 */
export const TYPE_SETS = {
  system: {
    label: "System",
    sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    heading: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  },
  grotesk: {
    label: "Grotesk",
    sans: "'Inter Variable', ui-sans-serif, system-ui, sans-serif",
    heading: "'Inter Variable', ui-sans-serif, system-ui, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  },
  editorial: {
    label: "Editorial",
    sans: "'Inter Variable', ui-sans-serif, system-ui, sans-serif",
    heading: "'Fraunces Variable', Georgia, 'Times New Roman', serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  },
  geometric: {
    label: "Geometric",
    sans: "'Figtree Variable', ui-sans-serif, system-ui, sans-serif",
    heading: "'Figtree Variable', ui-sans-serif, system-ui, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  }
};

/**
 * Curated accent colors, as `H S% L%` triples for `--primary-hsla`. A custom hex/hsla string is
 * also accepted by `applyAppearance` (for brand accents), so this is the suggested palette, not a
 * hard set.
 *
 * @type {Record<string, string>}
 */
export const ACCENTS = {
  orange: "25deg 95% 53%",
  azure: "210deg 100% 55%",
  burgundy: "348deg 55% 45%",
  ink: "222deg 18% 26%",
  emerald: "152deg 60% 40%",
  violet: "265deg 60% 58%"
};

/**
 * UI scale steps. Each maps a friendly step name to a `--ui-scale` multiplier applied to the root
 * font-size. Content (fonts, control heights, padding, gaps, icons) is rem-based and shrinks with
 * the scale for free; the layout frame (container + sidebar widths + their matching content
 * offsets) divides its rem by `--ui-scale` to cancel it out, so only content scales while the frame
 * holds its width. Default is `comfortable` (1 = no visual change).
 *
 * Below the md breakpoint (768px) the scale falls back to 1, since a phone gains no density from
 * smaller text. A desktop-only app, whose window can be narrower than that, keeps its scale at
 * every width by setting `data-ui-scale="every-width"` on `<html>` once.
 *
 * @type {Record<string, { label: string; value: number }>}
 */
export const SCALES = {
  comfortable: { label: "Comfortable", value: 1 },
  cozy: { label: "Cozy", value: 0.9 },
  compact: { label: "Compact", value: 0.8 }
};

/**
 * Looks are curated presets: a complete, opinionated pairing of palette + type-set + accent. They
 * are the primary appearance choice; the Customize panel edits the same three axes directly.
 *
 * @type {{
 *   id: string;
 *   label: string;
 *   description: string;
 *   palette: string;
 *   typeSet: string;
 *   accent: string;
 * }[]}
 */
export const LOOKS = [
  {
    id: "blueprint",
    label: "Blueprint",
    description: "Crisp light, restrained, architectural.",
    palette: "light",
    typeSet: "grotesk",
    accent: "ink"
  },
  {
    id: "editorial",
    label: "Editorial",
    description: "Warm ivory with a serif display. Considered and classy.",
    palette: "paper",
    typeSet: "editorial",
    accent: "burgundy"
  },
  {
    id: "signal",
    label: "Dim",
    description: "Focused, neutral developer console.",
    palette: "dim",
    typeSet: "grotesk",
    accent: "orange"
  },
  {
    id: "midnight",
    label: "Midnight",
    description: "Deep navy, sleek, premium.",
    palette: "midnight",
    typeSet: "grotesk",
    accent: "azure"
  }
];

/**
 * Applies a full appearance (palette + type-set + accent + scale) to the document. Palette runs
 * through the theme system (`data-theme` + `.dark`); the type-set drives `--font-*`; the accent
 * drives `--primary-hsla`; the scale drives `--ui-scale`. Accent may be a curated key from ACCENTS
 * or a raw `H S% L%` string. `scale` is a SCALES key; when omitted, `--ui-scale` is left untouched
 * so applying a Look (which carries no scale) never resets a user's chosen density.
 *
 * @param {{ palette: string; typeSet: string; accent: string; scale?: string }} appearance
 * @returns {void}
 */
export function applyAppearance({ palette, typeSet, accent, scale }) {
  if (!browser) return;

  applyTheme(palette);

  const set = TYPE_SETS[typeSet] || TYPE_SETS.grotesk;

  document.documentElement.style.setProperty("--font-sans", set.sans);
  document.documentElement.style.setProperty("--font-heading", set.heading);
  document.documentElement.style.setProperty("--font-mono", set.mono);

  document.documentElement.style.setProperty("--primary-hsla", ACCENTS[accent] || accent);

  if (scale !== undefined) {
    document.documentElement.style.setProperty("--ui-scale", String(SCALES[scale]?.value ?? 1));
  }
}

/**
 * Applies a Look preset by id.
 *
 * @param {string} id A Look id from LOOKS
 * @returns {void}
 */
export function applyLook(id) {
  const look = LOOKS.find((entry) => entry.id === id);

  if (look) applyAppearance(look);
}

export const toggleCommandPalette = () => {
  app.showCommandPalette = !app.showCommandPalette;
};

export const showCommandPalette = () => {
  app.showCommandPalette = true;
};

export const hideCommandPalette = () => {
  app.showCommandPalette = false;
};

export const toggleSidebar = () => {
  if (app.hasSidebar === false) return;

  // On mobile, deactivate right sidebar before showing left
  if (app.isMobile && !app.showSidebar) {
    app.showRightSidebar = false;
  }

  app.showSidebar = !app.showSidebar;
};

export const hideSidebar = () => {
  app.showSidebar = false;
};

export const showSidebar = () => {
  if (app.hasSidebar === false) return;

  if (app.isMobile) {
    app.showRightSidebar = false;
  }

  app.showSidebar = true;
};

export const toggleRightSidebar = () => {
  if (app.hasRightSidebar === false) return;

  // On mobile, deactivate left sidebar before showing right
  if (app.isMobile && !app.showRightSidebar) {
    app.showSidebar = false;
  }

  app.showRightSidebar = !app.showRightSidebar;
};

export const hideRightSidebar = () => {
  app.showRightSidebar = false;
};

export const showRightSidebar = () => {
  if (app.hasRightSidebar === false) return;

  if (app.isMobile) {
    app.showSidebar = false;
  }

  app.showRightSidebar = true;
};
