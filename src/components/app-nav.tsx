"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, ChevronDown, ClipboardList, CreditCard, FileBarChart, FileText, GraduationCap, Home, LayoutGrid, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = { today: LayoutGrid, students: Users, fees: CreditCard, programmes: GraduationCap, assessments: ClipboardList, results: BarChart3, home: Home, work: FileText, reports: FileBarChart, ai: Sparkles } as const;
export type NavIcon = keyof typeof ICONS;
/** `children` = a submenu (D-088), shown under its parent on large screens; `badge` = a count (e.g. waiting decisions). */
export type NavItem = { href: string; label: string; icon?: NavIcon; badge?: number; children?: NavItem[]; /** D-118: icon in a glowing gradient chip */ accent?: boolean };

/**
 * Panel navigation with the current section marked (aria-current). D-055:
 * `sidebar` = staff (dark navy, D-103: lighter navy on the active row; a scrolling row on small screens),
 * `pill` = student portal (white pill on the indigo bar).
 */
export function AppNav({ items, variant }: { items: NavItem[]; variant: "sidebar" | "pill" }) {
  const path = usePathname();
  // The section root (/staff, /student) only matches exactly; deeper items match their subtree.
  const isActive = (href: string) => (href.split("/").length === 2 ? path === href : path === href || path.startsWith(`${href}/`));

  if (variant === "pill") {
    return (
      <nav aria-label="Main" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white/[0.08] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((n) => {
          const active = isActive(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                active ? "bg-white text-portal" : "text-portal-soft hover:bg-white/10 hover:text-white",
              )}
            >
              {n.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:gap-0.5 lg:overflow-visible">
      {items.map((n) => (n.children ? <NavGroup key={n.href} item={n} isActive={isActive} /> : <SideLink key={n.href} item={n} active={isActive(n.href)} />))}
    </nav>
  );
}

const Badge = ({ n }: { n?: number }) =>
  n ? <span className="ml-auto rounded-full bg-saffron px-1.5 text-[11px] font-bold leading-[18px] text-[#2a1a00]" aria-label={`${n} waiting`}>{n}</span> : null;

function SideLink({ item, active, sub }: { item: NavItem; active: boolean; sub?: boolean }) {
  const Icon = item.icon ? ICONS[item.icon] : null;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
        sub ? "py-2 pl-10" : "py-2.5",
        // D-103: dark navy sidebar. Active = lighter navy row with a sky icon.
        active ? "bg-navy-3 font-semibold text-white [&>svg]:text-sky" : "font-medium text-mist hover:bg-white/[0.06] hover:text-white",
      )}
    >
      {Icon && <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />}
      {item.label}
      <Badge n={item.badge} />
    </Link>
  );
}

/** Icon as-is, or in a sky→violet gradient chip for an accent item (the AI assistant, D-118). */
function ItemIcon({ item }: { item: NavItem }) {
  const Icon = item.icon ? ICONS[item.icon] : null;
  if (!Icon) return null;
  if (!item.accent) return <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />;
  return (
    <span className="-my-1 -ml-1 flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky to-[#8b5cf6] text-white shadow-[0_0_14px_-2px_rgba(110,148,255,.7)]" aria-hidden>
      <Icon className="size-4" strokeWidth={2.2} />
    </span>
  );
}

/**
 * A menu item with a submenu. Opens by itself inside its section; clicking the row or the arrow only opens/closes it
 * (D-120), never navigates; the submenu items open the pages. Small screens show only the parent, which links to the section.
 */
function NavGroup({ item, isActive }: { item: NavItem; isActive: (href: string) => boolean }) {
  const inside = isActive(item.href);
  const [open, setOpen] = useState<boolean | null>(null);
  const shown = open ?? inside;
  const kids = item.children!;
  const path = usePathname();
  // The section's own page (e.g. Ask = /staff/ai) is active only on that exact URL, so pages outside the submenu
  // (Activity log, Agents: D-118) don't light it up.
  const childActive = (c: NavItem) => (c.href === item.href ? path === c.href : isActive(c.href));
  const total = kids.reduce((a, c) => a + (c.badge ?? 0), 0);
  return (
    <div className="contents lg:block">
      {/* One row shape like SideLink: the hover/active tint covers link + arrow together. */}
      <div
        className={cn(
          "flex items-center rounded-lg transition-colors",
          // Inside the section: tint only when collapsed; when open, the active child row carries the tint.
          inside ? cn("text-white", shown ? "hover:bg-white/[0.06]" : "bg-navy-3") : "text-mist hover:bg-white/[0.06] hover:text-white",
        )}
      >
        <Link
          href={item.href}
          onClick={(e) => {
            // D-120: on large screens the row only opens/closes the submenu; its items open the pages.
            // Small screens have no submenu, so there the row still goes to the section.
            if (window.matchMedia("(min-width: 1024px)").matches) { e.preventDefault(); setOpen(!shown); }
          }}
          aria-expanded={shown}
          className={cn("flex flex-1 items-center gap-2.5 py-2.5 pl-3 pr-1 text-sm whitespace-nowrap", inside ? "font-semibold" : "font-medium")}
        >
          <ItemIcon item={item} />
          {item.label}
          {!shown && <Badge n={total} />}
        </Link>
        <button
          type="button"
          onClick={() => setOpen(!shown)}
          aria-expanded={shown}
          aria-label={`${shown ? "Hide" : "Show"} ${item.label} menu`}
          className="hidden items-center justify-center self-stretch rounded-r-lg pl-1 pr-3 text-current opacity-60 hover:opacity-100 lg:flex"
        >
          <ChevronDown className={cn("size-4 transition-transform", shown && "rotate-180")} aria-hidden />
        </button>
      </div>
      {shown && (
        <div className="hidden lg:grid lg:gap-0.5" role="group" aria-label={item.label}>
          {kids.map((c) => <SideLink key={c.href} item={c} active={childActive(c)} sub />)}
        </div>
      )}
    </div>
  );
}
