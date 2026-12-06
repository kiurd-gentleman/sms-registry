import { cn } from "@/lib/utils";

/** The brief's bands: Fail <40, Pass 40–59, Merit 60–69, Distinction 70–100. Widths are the band's share of 0–100. */
const BANDS = [
  { name: "Fail", from: 0, to: 40, color: "bg-band-fail" },
  { name: "Pass", from: 40, to: 60, color: "bg-band-pass" },
  { name: "Merit", from: 60, to: 70, color: "bg-band-merit" },
  { name: "Distinction", from: 70, to: 100, color: "bg-band-distinction" },
] as const;

const bandOf = (mark: number) => BANDS.find((b) => mark < b.to) ?? BANDS[3];

/**
 * A mark placed on the 0–100 scale. `size="lg"` shows band names and boundaries and animates the
 * marker in once (CSS, honours reduced motion); `size="sm"` is a quiet inline version for tables.
 */
export function GradeScale({ mark, size = "lg" }: { mark: number; size?: "lg" | "sm" }) {
  const band = bandOf(mark);
  const label = `${mark} out of 100: ${band.name}`;

  if (size === "sm") {
    return (
      <div className="relative h-1.5 w-28 overflow-hidden rounded-full bg-muted" role="img" aria-label={label}>
        <div className={cn("absolute inset-y-0 left-0 rounded-full", band.color)} style={{ width: `${mark}%` }} />
        {[40, 60, 70].map((t) => <span key={t} className="absolute inset-y-0 w-px bg-white" style={{ left: `${t}%` }} />)}
      </div>
    );
  }

  return (
    <div role="img" aria-label={label}>
      <div className="relative pt-9">
        <div
          className="mark-marker absolute top-0 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${mark}%` }}
        >
          <span className="rounded-md bg-foreground px-2 py-0.5 text-sm font-bold text-white tabular-nums">{mark}</span>
          <span className="h-3 w-0.5 bg-foreground" />
        </div>
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {BANDS.map((b) => (
            <div key={b.name} className={cn(b.color, b.name === band.name ? "opacity-100" : "opacity-30")} style={{ width: `${b.to - b.from}%` }} />
          ))}
        </div>
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground tabular-nums">
        {[0, 40, 60, 70, 100].map((t) => (
          <span key={t} className={cn("absolute", t === 0 ? "left-0" : t === 100 ? "right-0" : "-translate-x-1/2")} style={t === 0 || t === 100 ? undefined : { left: `${t}%` }}>
            {t}
          </span>
        ))}
      </div>
      <div className="mt-1 flex text-xs">
        {BANDS.map((b) => (
          <span key={b.name} className={cn("truncate", b.name === band.name ? "font-semibold text-foreground" : "text-muted-foreground")} style={{ width: `${b.to - b.from}%` }}>
            {b.name}
          </span>
        ))}
      </div>
    </div>
  );
}
