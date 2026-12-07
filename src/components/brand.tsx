import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { cn } from "@/lib/utils";

/**
 * Logo + wordmark (D-055, mark D-116). `variant` picks the palette: "registry" (blue) or "portal" (saffron, student
 * portal); the mark is the same drawing. `tone` is the surface it sits on. `link={false}` when it's already inside a link.
 */
export function Brand({
  tone = "dark",
  variant = "registry",
  label = "SMS Registry",
  link = true,
  className,
}: {
  tone?: "dark" | "light";
  variant?: "registry" | "portal";
  label?: string;
  link?: boolean;
  className?: string;
}) {
  const inner = (
    <>
      <LogoMark palette={variant} className="size-8" />
      <span className={cn("text-[16px] font-bold tracking-tight", tone === "light" ? "text-white" : "text-ink")}>{label}</span>
    </>
  );
  const cls = cn("inline-flex items-center gap-2.5 rounded-md", className);
  return link ? <Link href="/" className={cls} aria-label="SMS Registry home">{inner}</Link> : <span className={cls}>{inner}</span>;
}
