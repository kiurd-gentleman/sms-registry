"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Scrolling area of the staff sidebar menu (D-150, D-155). Marks `data-more-above` / `data-more-below` when menu items
 * are hidden past an edge, so CSS (`.sidebar-scroll` in globals.css) fades that edge. Re-checked on scroll, when the
 * area is resized (window height) and when its content changes size (e.g. the AI assistant submenu opens or closes).
 */
export function SidebarScroll({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollHeight - el.clientHeight;
      el.toggleAttribute("data-more-above", max > 1 && el.scrollTop > 1);
      el.toggleAttribute("data-more-below", max > 1 && el.scrollTop < max - 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);
  return <div ref={ref} className={cn("sidebar-scroll", className)}>{children}</div>;
}
