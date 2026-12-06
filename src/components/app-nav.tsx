"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ClipboardList, CreditCard, FileText, GraduationCap, Home, LayoutGrid, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = { today: LayoutGrid, students: Users, fees: CreditCard, programmes: GraduationCap, assessments: ClipboardList, results: BarChart3, home: Home, work: FileText } as const;
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon?: NavIcon };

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
      {items.map((n) => {
        const active = isActive(n.href);
        const Icon = n.icon ? ICONS[n.icon] : null;
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm whitespace-nowrap transition-colors",
              active ? "bg-registry-tint font-semibold text-registry" : "font-medium text-[#3d4a5c] hover:bg-muted hover:text-ink",
            )}
          >
            {Icon && <Icon className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />}
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
