"use client";

import { Printer } from "lucide-react";

/** Opens the browser's print dialog; "Save as PDF" there gives a file (D-110). Hidden in the printout itself. */
export function PrintButton({ label = "Print / Save as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted print:hidden">
      <Printer className="size-4" aria-hidden />{label}
    </button>
  );
}
