"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, ChevronDown, ClipboardList, CreditCard, FileText, GraduationCap, Home, LayoutGrid, Sparkles, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = { today: LayoutGrid, students: Users, fees: CreditCard, programmes: GraduationCap, assessments: ClipboardList, results: BarChart3, home: Home, work: FileText, ai: Sparkles } as const;
export type NavIcon = keyof typeof ICONS;
/** `children` = a submenu (D-088), shown under its parent on large screens; `badge` = a count (e.g. waiting decisions). */
export type NavItem = { href: string; label: string; icon?: NavIcon; badge?: number; children?: NavItem[] };

/**
 * Panel navigation with the current section marked (aria-current). D-055:
 * `sidebar` = staff (blue tint on the active row; a scrolling row on small screens),
 * `pill` = student portal (white pill on the indigo bar).
 */
export function AppNav({ items, variant }: { items: NavItem[]; variant: "sidebar" | "pill" }) {
  const path = usePathname();
  // The section root (/staff, /student) only matches exactly; deeper items match their subtree.
  const isActive = (href: string) => (href.split("/").length === 2 ? path === href : path === href || path.startsWith(`${href}/`));

  if (variant === "pill") {
    return (
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
  n ? <span className="ml-auto rounded-full bg-warn px-1.5 text-[11px] font-bold leading-[18px] text-white" aria-label={`${n} waiting`}>{n}</span> : null;

function SideLink({ item, active, sub }: { item: NavItem; active: boolean; sub?: boolean }) {
  const Icon = item.icon ? ICONS[item.icon] : null;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-3 text-sm whitespace-nowrap transition-colors",
        sub ? "py-2 pl-10" : "py-2.5",
        active ? "bg-registry-tint font-semibold text-registry" : "font-medium text-[#3d4a5c] hover:bg-muted hover:text-ink",
      )}
    >
      {Icon && <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />}
      {item.label}
      <Badge n={item.badge} />
    </Link>
  );
}

/** A menu item with a submenu. Opens by itself inside its section; the arrow opens/closes it anywhere. Small screens show only the parent. */
function NavGroup({ item, isActive }: { item: NavItem; isActive: (href: string) => boolean }) {
  const inside = isActive(item.href);
  const [open, setOpen] = useState<boolean | null>(null);
  const shown = open ?? inside;
  const kids = item.children!;
  const childActive = (c: NavItem) => (c.href === item.href ? isActive(c.href) && !kids.some((k) => k !== c && isActive(k.href)) : isActive(c.href));
  const total = kids.reduce((a, c) => a + (c.badge ?? 0), 0);
  const Icon = item.icon ? ICONS[item.icon] : null;
  return (
    <div className="contents lg:block">
      {/* One row shape like SideLink: the hover/active tint covers link + arrow together. */}
      <div
        className={cn(
          "flex items-center rounded-lg transition-colors",
          // Inside the section: tint only when collapsed; when open, the active child row carries the tint.
          inside ? cn("text-registry", shown ? "hover:bg-muted" : "bg-registry-tint") : "text-[#3d4a5c] hover:bg-muted hover:text-ink",
        )}
      >
        <Link
          href={item.href}
          className={cn("flex flex-1 items-center gap-2.5 py-2.5 pl-3 pr-1 text-sm whitespace-nowrap", inside ? "font-semibold" : "font-medium")}
        >
          {Icon && <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />}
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
