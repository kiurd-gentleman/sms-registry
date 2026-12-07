"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/utils";
import { useSectionNav } from "@/lib/use-section-nav";

/**
 * Landing page sticky bar (D-113, D-114), same behaviour as the report jump list (D-111):
 * - slides down as soon as you scroll a little (> 60px); same menu as the hero header (one `MENU` list in page.tsx),
 *   but a frosted white bar (D-115) so it stands out over the navy hero: dark text, blue Sign in;
 * - the menu item for the section you're reading turns blue with a blue underline that slides between items;
 * - every in-page `#link` smooth-scrolls and the target section's heading glows (`.landing-flash`).
 * Reduced motion: instant jumps, no glow, no slide.
 */
export function LandingNav({ sections }: { sections: { id: string; label: string }[] }) {
  const ids = sections.map((s) => s.id);
  const { active, go } = useSectionNav(ids, { flashClass: "landing-flash" });
  const [shown, setShown] = useState(false);
  const refs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [line, setLine] = useState<{ x: number; w: number } | null>(null);

  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Any "#section" link on the page (hero menu, "See how it works") uses the same smooth jump.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.('a[href^="#"]');
      const id = a?.getAttribute("href")?.slice(1);
      if (id && ids.includes(id) && go(id)) e.preventDefault();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  });

  // Sliding underline: measure the active link (items differ in width).
  useLayoutEffect(() => {
    const el = active ? refs.current[active] : null;
    setLine(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  }, [active, shown]);

  const toTop = (e: React.MouseEvent) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    history.replaceState(null, "", location.pathname);
  };

  return (
    <div
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b border-[#e3e8f2] bg-white/90 text-ink shadow-[0_8px_28px_-14px_rgba(11,20,36,.35)] backdrop-blur-md backdrop-saturate-150 transition-transform duration-300 ease-out motion-reduce:transition-none print:hidden",
        shown ? "translate-y-0" : "-translate-y-full",
      )}
      aria-hidden={!shown}
      inert={!shown}
    >
      <header className="mx-auto flex w-full max-w-[92rem] items-center justify-between gap-4 px-4 py-3 sm:px-8 xl:px-12">
        <a href="#top" onClick={toTop} aria-label="SMS Registry, back to top" className="rounded-md"><Brand tone="dark" link={false} /></a>
        <nav aria-label="Page sections" className="relative flex items-center gap-7 text-sm font-medium">
          {sections.map((s) => (
            <a
              key={s.id}
              ref={(el) => { refs.current[s.id] = el; }}
              href={`#${s.id}`}
              aria-current={s.id === active ? "location" : undefined}
              className={cn("hidden rounded-sm py-1 transition-colors md:inline", s.id === active ? "font-semibold text-registry" : "text-[#4a5670] hover:text-ink")}
            >
              {s.label}
            </a>
          ))}
          {line && (
            <span
              aria-hidden
              className="absolute -bottom-0.5 left-0 hidden h-0.5 rounded-full bg-registry transition-[transform,width] duration-300 ease-out motion-reduce:transition-none md:block"
              style={{ width: line.w, transform: `translateX(${line.x}px)` }}
            />
          )}
          <Link href="/login" className="inline-flex h-10 items-center rounded-xl bg-registry px-5 font-bold text-white transition-colors hover:bg-registry-deep">Sign in</Link>
        </nav>
      </header>
    </div>
  );
}
