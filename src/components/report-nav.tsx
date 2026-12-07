"use client";

import { cn } from "@/lib/utils";
import { useSectionNav } from "@/lib/use-section-nav";

/**
 * "On this report" jump list (D-111): smooth-scrolls to a section, briefly highlights it, and marks the section
 * you're reading as you scroll (sliding indicator). Behaviour lives in `useSectionNav` (shared with the landing bar).
 */
export function ReportNav({ sections }: { sections: { id: string; label: string }[] }) {
  const { active, go } = useSectionNav(sections.map((s) => s.id), { flashClass: "report-flash", startActive: true });
  const index = Math.max(0, sections.findIndex((s) => s.id === active));
  return (
    <nav aria-label="Report sections" className="hidden xl:sticky xl:top-6 xl:block print:hidden">
      <p className="mb-2 px-3 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">On this report</p>
      <ul className="relative grid text-sm">
        <span aria-hidden className="absolute left-0 h-10 w-full rounded-lg bg-registry-tint transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateY(${index * 2.5}rem)` }} />
        <span aria-hidden className="absolute left-0 h-10 w-[3px] rounded-full bg-primary transition-transform duration-300 ease-out motion-reduce:transition-none" style={{ transform: `translateY(${index * 2.5}rem)` }} />
        {sections.map((s) => {
          const on = s.id === active;
          return (
            <li key={s.id} className="relative">
              <a
                href={`#${s.id}`}
                onClick={(e) => { if (go(s.id)) e.preventDefault(); }}
                aria-current={on ? "location" : undefined}
                className={cn("flex h-10 items-center rounded-lg px-3 font-medium transition-colors", on ? "text-primary" : "text-foreground hover:bg-muted/60")}
              >
                {s.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
