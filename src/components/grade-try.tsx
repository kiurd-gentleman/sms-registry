"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const BANDS = [
  { name: "Fail", range: "0–39", share: 40, color: "bg-[#e0625a]" },
  { name: "Pass", range: "40–59", share: 20, color: "bg-[#7fb08f]" },
  { name: "Merit", range: "60–69", share: 10, color: "bg-[#4fa3b0]" },
  { name: "Distinction", range: "70–100", share: 30, color: "bg-sky" },
];
const SAMPLES = [35, 52, 64, 78];
const bandOf = (m: number) => (m < 40 ? "Fail" : m < 60 ? "Pass" : m < 70 ? "Merit" : "Distinction");

/** Landing grade scale (D-103): pick a sample mark, the marker slides to its band. Same cut-offs as the database. */
export function GradeTry() {
  const [mark, setMark] = useState(64);
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div>
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">One grading scale, everywhere</h2>
        <p className="mt-4 leading-relaxed text-mist">A mark from 0 to 100 becomes a band in the database, so the gradebook, the transcript and the student view always agree. Try a mark:</p>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Sample marks">
          {SAMPLES.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setMark(v)}
              aria-pressed={v === mark}
              className={cn(
                "h-11 min-w-14 rounded-lg border px-3 text-[15px] font-bold tabular-nums transition-colors",
                v === mark ? "border-white bg-white text-navy" : "border-white/30 text-white hover:bg-white/10",
              )}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="relative h-14" aria-live="polite">
          <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center transition-[left] duration-500 ease-out motion-reduce:transition-none" style={{ left: `${mark}%` }}>
            <span className="rounded-lg bg-white px-3 py-1 text-[15px] font-extrabold whitespace-nowrap text-navy tabular-nums">{mark} · {bandOf(mark)}</span>
            <span className="h-4 w-0.5 bg-white" aria-hidden />
          </div>
        </div>
        <div className="flex h-4 overflow-hidden rounded-full" aria-hidden>
          {BANDS.map((b) => <div key={b.name} className={b.color} style={{ width: `${b.share}%` }} />)}
        </div>
        <div className="mt-3 flex text-sm">
          {BANDS.map((b) => (
            <div key={b.name} style={{ width: `${b.share}%` }} className="min-w-0 pr-2">
              <p className="truncate font-bold">{b.name}</p>
              <p className="text-mist tabular-nums">{b.range}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
