import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Wordmark (D-055). `variant` picks the mark: "registry" = blue tile with ledger lines,
 * "portal" = saffron disc with a mortarboard. `tone` is the surface it sits on.
 */
export function Brand({
  tone = "dark",
  variant = "registry",
  label = "SMS Registry",
  className,
}: {
  tone?: "dark" | "light";
  variant?: "registry" | "portal";
  label?: string;
  className?: string;
}) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2.5 rounded-md", className)} aria-label="SMS Registry home">
      {variant === "registry" ? (
        <svg viewBox="0 0 30 30" className="size-7 shrink-0" aria-hidden>
          <rect width="30" height="30" rx="7" fill="var(--registry)" />
          <path d="M9 10h12M9 15h8M9 20h12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
          <circle cx="16" cy="16" r="15" fill="var(--saffron)" />
          <path d="M9 13l7-4 7 4-7 4z" fill="var(--portal)" />
          <path d="M12 15v5c2 1.6 6 1.6 8 0v-5" stroke="var(--portal)" strokeWidth="2" fill="none" />
        </svg>
      )}
      <span className={cn("text-[16px] font-bold tracking-tight", tone === "light" ? "text-white" : "text-ink")}>{label}</span>
    </Link>
  );
}
