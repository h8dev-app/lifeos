/**
 * Themes and appearance. Colors live here (one source for the page and the
 * previews in Réglages); app.css derives the rest (surfaces, panels…) with
 * color-mix(). Applied as CSS variables on <html>.
 */
import { invoke } from "@tauri-apps/api/core";

export interface Palette {
  dark: boolean;
  /** Veil over the background, and fallback background. */
  veil: string;
  /** Panels (home blocks, columns, bars). Their opacity is a setting. */
  panel: string;
  /** Dialogs and pop-up lists: always opaque. */
  popup: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
}

/** Illustrated backgrounds of the ambiances (components/scenes). */
export type SceneId = "plage" | "palmiers" | "soleil" | "sousbois" | "sapins" | "minuit" | "neon" | "cite";

export type ThemeId = "graphite" | "nuit" | "foret" | "clair" | "sable" | SceneId;
export type ThemeChoice = ThemeId | "auto";
export type AccentId = "theme" | "bleu" | "violet" | "vert" | "orange" | "rose" | "gris";

export const THEMES: Record<ThemeId, { label: string; scene?: SceneId } & Palette> = {
  graphite: {
    label: "Graphite", dark: true, veil: "#0e0f11", panel: "#18191c", popup: "#1f2024",
    text: "#ececef", muted: "#9a9ca3", border: "rgba(255, 255, 255, 0.09)", accent: "#7c9cff",
  },
  nuit: {
    label: "Nuit", dark: true, veil: "#090d15", panel: "#111725", popup: "#172033",
    text: "#e8edf6", muted: "#8e9ab0", border: "rgba(160, 185, 255, 0.11)", accent: "#5aa9ff",
  },
  foret: {
    label: "Forêt", dark: true, veil: "#0a0f0c", panel: "#131a16", popup: "#19221d",
    text: "#e6efe9", muted: "#8fa398", border: "rgba(180, 255, 210, 0.09)", accent: "#5fc492",
  },
  clair: {
    label: "Clair", dark: false, veil: "#f2f2f4", panel: "#ffffff", popup: "#ffffff",
    text: "#1b1c1f", muted: "#6c6e76", border: "rgba(0, 0, 0, 0.09)", accent: "#3b63f3",
  },
  sable: {
    label: "Sable", dark: false, veil: "#f1ece4", panel: "#fbf8f3", popup: "#fffdf9",
    text: "#2a2520", muted: "#85796b", border: "rgba(60, 40, 20, 0.11)", accent: "#c0703f",
  },
  // Ambiances: colours + an illustrated background (shown with "Décor de l'ambiance").
  plage: {
    label: "Plage", scene: "plage", dark: false, veil: "#e6f4f3", panel: "#fbfefe", popup: "#ffffff",
    text: "#10302f", muted: "#587573", border: "rgba(10, 70, 70, 0.13)", accent: "#0b8580",
  },
  palmiers: {
    label: "Palmiers", scene: "palmiers", dark: true, veil: "#1a0f1c", panel: "#25152b", popup: "#2d1a34",
    text: "#fbe9f1", muted: "#c49cb2", border: "rgba(255, 190, 220, 0.13)", accent: "#ff9a5c",
  },
  soleil: {
    label: "Plein soleil", scene: "soleil", dark: false, veil: "#fff5d9", panel: "#fffdf6", popup: "#fffefb",
    text: "#36290a", muted: "#857248", border: "rgba(120, 90, 10, 0.15)", accent: "#b25f00",
  },
  sousbois: {
    label: "Forêt", scene: "sousbois", dark: true, veil: "#0a130e", panel: "#121f18", popup: "#18281f",
    text: "#e3f1e7", muted: "#8cb099", border: "rgba(170, 255, 200, 0.11)", accent: "#7bd389",
  },
  sapins: {
    label: "Sapins", scene: "sapins", dark: true, veil: "#0c1626", panel: "#142238", popup: "#1a2b45",
    text: "#eaf2ff", muted: "#9fb2cf", border: "rgba(190, 215, 255, 0.13)", accent: "#8ec5ff",
  },
  minuit: {
    label: "Minuit", scene: "minuit", dark: true, veil: "#000000", panel: "#09090b", popup: "#111114",
    text: "#e4e4e9", muted: "#83838d", border: "rgba(255, 255, 255, 0.08)", accent: "#a395ff",
  },
  neon: {
    label: "Futuriste", scene: "neon", dark: true, veil: "#0c0517", panel: "#160b26", popup: "#1d0f33",
    text: "#f4eaff", muted: "#ab95cb", border: "rgba(255, 90, 220, 0.18)", accent: "#ff5ad1",
  },
  cite: {
    label: "Cité du futur", scene: "cite", dark: false, veil: "#eef0ff", panel: "#ffffff", popup: "#ffffff",
    text: "#221a49", muted: "#69639a", border: "rgba(60, 40, 160, 0.13)", accent: "#6a4cf2",
  },
};

export const THEME_CHOICES: ThemeChoice[] = ["auto", "graphite", "nuit", "foret", "clair", "sable"];
export const AMBIANCE_CHOICES: SceneId[] = ["plage", "palmiers", "soleil", "sousbois", "sapins", "minuit", "neon", "cite"];

/** The illustrated background of a theme choice, if it has one. */
export function sceneOf(choice: string): SceneId | null {
  return isThemeId(choice) ? (THEMES[choice].scene ?? null) : null;
}

export type BackgroundMode = "wallpaper" | "transparent" | "scene";

/**
 * What is really shown behind the panels: the scene needs a theme that has
 * one (otherwise the wallpaper); only "transparent" lets the desktop through.
 */
export function effectiveBackground(mode: string, choice: string): BackgroundMode {
  if (mode === "transparent") return "transparent";
  if (mode === "scene" && sceneOf(choice)) return "scene";
  return "wallpaper";
}

/** Accent colors, one shade for dark themes and one for light themes (contrast). */
export const ACCENTS: Record<Exclude<AccentId, "theme">, { label: string; dark: string; light: string }> = {
  bleu: { label: "Bleu", dark: "#7c9cff", light: "#3b63f3" },
  violet: { label: "Violet", dark: "#a78bfa", light: "#7c4ddb" },
  vert: { label: "Vert", dark: "#5fc492", light: "#1f9d61" },
  orange: { label: "Orange", dark: "#f0a35e", light: "#c8661c" },
  rose: { label: "Rose", dark: "#f28bb3", light: "#c83d76" },
  gris: { label: "Gris", dark: "#b8bac0", light: "#4b4d55" },
};

export const ACCENT_CHOICES: AccentId[] = ["theme", "bleu", "violet", "vert", "orange", "rose", "gris"];

const isThemeId = (v: string): v is ThemeId => v in THEMES;

/** "auto" follows the system (dark: Graphite, light: Clair). */
export function resolveTheme(choice: string, systemDark: boolean): ThemeId {
  if (isThemeId(choice)) return choice;
  return systemDark ? "graphite" : "clair";
}

export function paletteOf(theme: ThemeId, accent: string): Palette {
  const base = THEMES[theme];
  const a = accent in ACCENTS ? ACCENTS[accent as keyof typeof ACCENTS] : null;
  return { ...base, accent: a ? (base.dark ? a.dark : a.light) : base.accent };
}

/** CSS variables for a palette (pure, tested). */
export function themeTokens(p: Palette): Record<string, string> {
  return {
    "--veil": p.veil,
    "--panel": p.panel,
    "--popup": p.popup,
    "--text": p.text,
    "--text-muted": p.muted,
    "--border": p.border,
    "--accent": p.accent,
    "--on-accent": p.dark ? p.veil : "#ffffff",
    "--ok": p.dark ? "#5cc98a" : "#1f9d55",
    "--error": p.dark ? "#ef6b6b" : "#d64545",
    "--warn": p.dark ? "#e5b450" : "#b7791f",
    "--shadow": p.dark ? "0 12px 32px rgba(0, 0, 0, 0.35)" : "0 12px 32px rgba(20, 20, 30, 0.12)",
    "--backdrop": p.dark ? "rgba(0, 0, 0, 0.45)" : "rgba(30, 30, 40, 0.2)",
    /** Text drawn straight over the desktop (hints, toolbars). */
    "--loose-shadow": p.dark ? "0 1px 3px rgba(0, 0, 0, 0.6)" : "0 1px 3px rgba(255, 255, 255, 0.8)",
  };
}

export type UiStyle = "sobre" | "glass";

/** Values a style puts in place when chosen (the sliders can change them after). */
export const STYLE_PRESETS: Record<UiStyle, { panelOpacity: number; glassBlur: number }> = {
  sobre: { panelOpacity: 0.94, glassBlur: 0 },
  glass: { panelOpacity: 0.6, glassBlur: 22 },
};

export interface Appearance {
  style: string;
  theme: string;
  accent: string;
  backgroundMode: BackgroundMode;
  overlayOpacity: number;
  /** Veil over an ambiance's scene (kept apart from the desktop veil). */
  sceneDim: number;
  panelOpacity: number;
  glassBlur: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

let current: Partial<Appearance> = {};
let themeAnimTimer: ReturnType<typeof setTimeout> | undefined;
let systemListener = false;
const listeners = new Set<(p: Palette) => void>();

/** Called with the new palette each time the theme changes (terminal colors). */
export function onThemeChange(fn: (p: Palette) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function currentPalette(): Palette {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  return paletteOf(resolveTheme(current.theme ?? "auto", dark), current.accent ?? "theme");
}

/** Apply appearance settings; a partial object = live preview of one value. */
export function applyAppearance(s: Partial<Appearance>): void {
  current = { ...current, ...s };
  const root = document.documentElement;
  if (s.style !== undefined) root.dataset.style = s.style === "glass" ? "glass" : "sobre";
  if (s.theme !== undefined || s.accent !== undefined) {
    // Cross-fade colors when the theme changes after start-up.
    if (root.dataset.theme) {
      root.classList.add("theme-anim");
      clearTimeout(themeAnimTimer);
      themeAnimTimer = setTimeout(() => root.classList.remove("theme-anim"), 400);
    }
    const p = currentPalette();
    for (const [k, v] of Object.entries(themeTokens(p))) root.style.setProperty(k, v);
    root.style.colorScheme = p.dark ? "dark" : "light";
    root.dataset.theme = p.dark ? "dark" : "light";
    listeners.forEach((fn) => fn(p));
    if (!systemListener) {
      systemListener = true;
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (current.theme === "auto") applyAppearance({ theme: "auto" });
      });
    }
  }
  // Screen widgets never set a background mode: they keep their own window.
  if (current.backgroundMode !== undefined && (s.backgroundMode !== undefined || s.theme !== undefined)) {
    const bg = effectiveBackground(current.backgroundMode ?? "transparent", current.theme ?? "auto");
    const changed = root.dataset.bg !== bg;
    root.dataset.bg = bg;
    // Rust picks full screen or maximized window (Wayland hides what is under full screen windows).
    if (changed || s.backgroundMode !== undefined) {
      invoke("overlay_set_transparent", { transparent: bg === "transparent" }).catch((e) => console.error("overlay mode", e));
    }
  }
  if (s.overlayOpacity !== undefined || s.sceneDim !== undefined || s.backgroundMode !== undefined || s.theme !== undefined) {
    const tint = root.dataset.bg === "scene" ? current.sceneDim ?? 0.15 : current.overlayOpacity ?? 0.3;
    root.style.setProperty("--overlay-tint", pct(clamp(tint, 0, 0.95)));
  }
  if (s.panelOpacity !== undefined) root.style.setProperty("--panel-opacity", pct(clamp(s.panelOpacity, 0, 1)));
  if (s.glassBlur !== undefined) root.style.setProperty("--glass-blur", `${clamp(s.glassBlur, 0, 40)}px`);
}
