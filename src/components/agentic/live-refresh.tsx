"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While a task is still working, re-read the page every 2 s (D-087: polling instead of SSE). */
export function LiveRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}
