"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/** `dark` sits on the indigo portal bar (round, outlined); `light` sits on white (staff sidebar). */
export function SignOutButton({ tone, full }: { tone: "dark" | "light"; full?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
    router.refresh();
  }
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 border px-3.5 text-sm font-semibold transition-colors disabled:opacity-60",
        tone === "dark" ? "rounded-full border-white/30 text-white hover:bg-white/10" : "rounded-lg border-border text-ink hover:bg-muted",
        full && "w-full",
      )}
    >
      <LogOut className="size-4" aria-hidden />
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
