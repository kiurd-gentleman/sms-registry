"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-render from the server every 2 s while something is running. */
export function Live({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(t);
  }, [active, router]);
  return null;
}
