"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

/** `dark` sits on the indigo portal bar (round, outlined); `light` on white; `navy` = the dark staff sidebar (D-103); `iconOnly` = square icon button. */
export function SignOutButton({ tone, full, iconOnly }: { tone: "dark" | "light" | "navy"; full?: boolean; iconOnly?: boolean }) {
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
        tone === "dark" ? "rounded-full border-white/30 text-white hover:bg-white/10"
          : tone === "navy" ? "rounded-lg border-white/15 text-mist hover:bg-white/10 hover:text-white"
          : "rounded-lg border-border text-ink hover:bg-muted",
        full && "w-full",
        iconOnly && "size-9 px-0",
      )}
      aria-label={iconOnly ? "Sign out" : undefined}
      title={iconOnly ? "Sign out" : undefined}
    >
      <LogOut className="size-4" aria-hidden />
      {!iconOnly && (busy ? "Signing out…" : "Sign out")}
    </button>
  );
}
