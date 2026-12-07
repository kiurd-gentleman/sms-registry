"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shared "jump to section" behaviour (D-111, D-113), used by the report jump list and the landing page bar:
 * - `go(id)`: smooth scroll (instant with reduced motion), `#hash` in the URL, focus, and a short highlight by adding
 *   `flashClass` to the section (restarted on repeat clicks; skipped with reduced motion).
 * - `active`: the section you're reading = last one whose top passed the upper third of the screen; the last one at the
 *   very bottom; a clicked section near the end stays active while it's on screen. `undefined` above the first
 *   section unless `startActive`.
 */
export function useSectionNav(ids: string[], { flashClass, startActive = false }: { flashClass: string; startActive?: boolean }) {
  const [active, setActive] = useState<string | undefined>(startActive ? ids[0] : undefined);
  const lock = useRef<number | null>(null);
  const clicked = useRef<string | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    const els = key.split(",").map((id) => document.getElementById(id)).filter((e): e is HTMLElement => Boolean(e))
      // Page order, not menu order (the landing menu lists How it works before Staff & students).
      .sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const update = () => {
      if (lock.current) return; // keep the clicked item while the smooth scroll runs
      const target = clicked.current ? document.getElementById(clicked.current) : null;
      if (target) {
        const top = target.getBoundingClientRect().top;
        if (top >= -8 && top < window.innerHeight * 0.6) return setActive(target.id);
        clicked.current = null;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const line = window.innerHeight / 3;
      let current = startActive ? els[0]?.id : undefined;
      for (const el of els) if (el.getBoundingClientRect().top <= line) current = el.id;
      setActive(atBottom ? els.at(-1)?.id : current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [key, startActive]);

  function go(id: string) {
    const el = document.getElementById(id);
    if (!el) return false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setActive(id);
    clicked.current = id;
    if (lock.current) window.clearTimeout(lock.current);
    lock.current = window.setTimeout(() => { lock.current = null; }, reduce ? 0 : 900);
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
    if (!reduce) {
      el.classList.remove(flashClass);
      void el.offsetWidth; // restart the animation on a repeat click
      el.classList.add(flashClass);
    }
    return true;
  }

  return { active, go };
}
