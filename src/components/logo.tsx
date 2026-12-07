import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The SMS Registry logo mark (D-116): a mortarboard resting on a student record card, with a saffron tassel.
 * One drawing everywhere; `palette` only recolours it: "registry" (blue tile, staff + landing + sign-in) or
 * "portal" (saffron tile with indigo, student portal). The same paths are in app/icon.svg (favicon).
 */
export function LogoMark({ palette = "registry", className }: { palette?: "registry" | "portal"; className?: string }) {
  const id = useId().replace(/:/g, "");
  const c = palette === "registry"
    ? { from: "#3d72f2", to: "#1b3fae", card: "#ffffff", line: "#2457d6", cap: "#ffffff", capEdge: "#1b3fae", tassel: "#f5b93b" }
    : { from: "#ffc94d", to: "#e89b12", card: "#ffffff", line: "#2a2470", cap: "#2a2470", capEdge: "#ffe3a3", tassel: "#2a2470" };
  return (
    <svg viewBox="0 0 40 40" className={cn("size-7 shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={`lg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.from} />
          <stop offset="1" stopColor={c.to} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill={`url(#lg${id})`} />
      {/* record card */}
      <rect x="9.5" y="17" width="21" height="14.5" rx="2.6" fill={c.card} />
      <path d="M13.5 23.2h13M13.5 27.4h8.5" stroke={c.line} strokeWidth="2.1" strokeLinecap="round" />
      {/* mortarboard */}
      <path d="M20 6.8 33 12.6 20 18.4 7 12.6Z" fill={c.cap} stroke={c.capEdge} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M31 13.5v5.2" stroke={c.tassel} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="31" cy="19.6" r="1.6" fill={c.tassel} />
    </svg>
  );
}
