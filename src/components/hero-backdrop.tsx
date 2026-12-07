import { Award, BookOpen, CalendarDays, ClipboardCheck, FileCheck2, GraduationCap, IdCard, PoundSterling, ScrollText, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Moving background for the navy hero (D-116): slow "liquid" light (three blurred colour blobs drifting) and
 * watermark-style project objects floating behind the content: mortarboard, book, certificate, pound coin,
 * calendar, student ID, graded paper, checklist, award. Pure CSS (no JS), pointer-events off, hidden from screen
 * readers, still with reduced motion. Objects near the text are kept faint so the headline stays readable.
 * `variant="panel"` = the sign-in side panel (D-117): fewer objects placed for a tall, narrow column.
 */
type Floater = { Icon: LucideIcon; top: string; left: string; size: number; dur: number; delay: number; rot: number; opacity: string; blur?: boolean; hideSm?: boolean };

const HERO: Floater[] = [
  { Icon: GraduationCap, top: "12%", left: "4%", size: 64, dur: 18, delay: 0, rot: -12, opacity: "opacity-[0.10]" },
  { Icon: BookOpen, top: "68%", left: "8%", size: 52, dur: 22, delay: -6, rot: 8, opacity: "opacity-[0.08]", blur: true },
  { Icon: PoundSterling, top: "30%", left: "44%", size: 40, dur: 16, delay: -3, rot: 14, opacity: "opacity-[0.07]", hideSm: true },
  { Icon: ScrollText, top: "88%", left: "56%", size: 56, dur: 24, delay: -10, rot: -6, opacity: "opacity-[0.09]", hideSm: true },
  { Icon: CalendarDays, top: "14%", left: "47%", size: 46, dur: 20, delay: -4, rot: -10, opacity: "opacity-[0.08]", hideSm: true },
  { Icon: IdCard, top: "18%", left: "88%", size: 58, dur: 19, delay: -8, rot: 12, opacity: "opacity-[0.10]" },
  { Icon: FileCheck2, top: "86%", left: "84%", size: 50, dur: 23, delay: -12, rot: 6, opacity: "opacity-[0.09]", blur: true, hideSm: true },
  { Icon: ClipboardCheck, top: "52%", left: "94%", size: 44, dur: 17, delay: -2, rot: -14, opacity: "opacity-[0.08]" },
  { Icon: Award, top: "40%", left: "2%", size: 40, dur: 21, delay: -9, rot: 10, opacity: "opacity-[0.07]", hideSm: true },
];

/** Sign-in side panel (tall, narrow): objects kept in the middle band, clear of the logo (top) and the text (bottom). */
const PANEL: Floater[] = [
  { Icon: GraduationCap, top: "16%", left: "58%", size: 72, dur: 18, delay: 0, rot: -12, opacity: "opacity-[0.12]" },
  { Icon: IdCard, top: "26%", left: "10%", size: 54, dur: 20, delay: -7, rot: 10, opacity: "opacity-[0.10]" },
  { Icon: PoundSterling, top: "38%", left: "72%", size: 40, dur: 16, delay: -3, rot: 14, opacity: "opacity-[0.09]" },
  { Icon: BookOpen, top: "44%", left: "30%", size: 50, dur: 22, delay: -11, rot: -6, opacity: "opacity-[0.08]", blur: true },
  { Icon: ClipboardCheck, top: "8%", left: "84%", size: 38, dur: 17, delay: -5, rot: -14, opacity: "opacity-[0.08]" },
  { Icon: Award, top: "30%", left: "84%", size: 36, dur: 21, delay: -9, rot: 8, opacity: "opacity-[0.07]" },
];

export function HeroBackdrop({ variant = "hero" }: { variant?: "hero" | "panel" }) {
  const FLOATERS = variant === "hero" ? HERO : PANEL;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* liquid light */}
      <div className="hero-blob absolute -top-40 -left-32 size-[34rem] rounded-full bg-registry/35 blur-[110px]" />
      <div className="hero-blob hero-blob-2 absolute top-1/3 -right-40 size-[30rem] rounded-full bg-sky/25 blur-[120px]" />
      <div className="hero-blob hero-blob-3 absolute -bottom-48 left-1/3 size-[28rem] rounded-full bg-[#7c5cff]/20 blur-[120px]" />
      {/* floating objects */}
      {FLOATERS.map(({ Icon, top, left, size, dur, delay, rot, opacity, blur, hideSm }, i) => (
        <span
          key={i}
          className={cn("hero-float absolute text-white", opacity, blur && "blur-[1.5px]", hideSm && "hidden md:block")}
          style={{ top, left, animationDuration: `${dur}s`, animationDelay: `${delay}s`, ["--rot" as string]: `${rot}deg` }}
        >
          <Icon style={{ width: size, height: size }} strokeWidth={1.4} />
        </span>
      ))}
    </div>
  );
}
