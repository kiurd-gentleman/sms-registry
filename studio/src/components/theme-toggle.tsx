"use client";

import { useState } from "react";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

export function ThemeToggle({ initial }: { initial: Theme }) {
  const [t, setT] = useState(initial);
  const pick = (v: Theme) => {
    setT(v);
    document.cookie = `${THEME_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.dataset.theme = v;
  };
  const b = (v: Theme, label: string) => (
    <button type="button" onClick={() => pick(v)} aria-pressed={t === v}
      className={`h-7 rounded-md px-2.5 text-xs ${t === v ? "bg-raised text-text shadow-[0_0_0_1px_var(--line2)]" : "text-muted"}`}>{label}</button>
  );
  return <div role="group" aria-label="Appearance" className="flex rounded-lg border border-line bg-sunken p-0.5">{b("light", "Light")}{b("dark", "Dark")}</div>;
}
