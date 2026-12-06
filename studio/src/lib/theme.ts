// Plain module (no "use client"): server code imports these values.
export type Theme = "dark" | "light";
export const THEME_COOKIE = "ds_theme";
export const readTheme = (v: string | undefined): Theme => (v === "light" ? "light" : "dark");
