import { Award, BookOpen, CalendarDays, BookMarked, ClipboardCheck, GraduationCap, IdCard, Library, NotebookPen, PoundSterling, ScrollText, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Moving background for the navy hero (D-116): slow "liquid" light (three blurred colour blobs drifting) and
 * watermark-style project objects floating behind the content: mortarboard, book, certificate, pound coin,
 * calendar, student ID, graded paper, checklist, award. Pure CSS (no JS), pointer-events off, hidden from screen
 * readers, still with reduced motion. Hero objects sit only in empty space: the side margins (wide screens), the gap
 * between copy and card, and the band under the content (D-131).
 * `variant="panel"` = the sign-in side panel (D-117): fewer objects placed for a tall, narrow column.
 */
type Floater = {
  Icon: LucideIcon;
  /** CSS position (top/bottom + left/right); hero objects are anchored to the 92rem content box (D-130), not the viewport. */
  at: { top?: string; bottom?: string; left?: string; right?: string };
  size: number; dur: number; delay: number; rot: number; opacity: string; blur?: boolean;
  /** Breakpoint classes for where it shows (default: always). */
  show?: string;
};

// Landing hero geometry (page.tsx, D-130): content box = max-w-[92rem] with 48px padding at xl; card column 34rem; column gap 80px at xl.
const GUTTER = "max((100% - 92rem) / 2, 0px)"; // empty margin outside the content box (0 below 1472px)
const inGutter = (size: number) => `calc(${GUTTER} / 2 - ${size / 2}px)`; // centred in that margin
const WIDE = "hidden min-[1720px]:block"; // margins are wide enough (≥ ~120px) to hold an object

const MID = "calc(50% - 2.25rem)";
const fromCopy = (px: number) => `calc(${GUTTER} + 48px + ${px}px)`; // offset from the content box's left edge (copy column) // middle of the content box: right of the paragraph/buttons, left of the card (lg+)
const HERO: Floater[] = [
  // left margin (very wide screens)
  { Icon: GraduationCap, at: { top: "14%", left: inGutter(96) }, size: 96, dur: 18, delay: 0, rot: -12, opacity: "opacity-[0.10]", show: WIDE },
  { Icon: Award, at: { top: "46%", left: inGutter(64) }, size: 64, dur: 21, delay: -9, rot: 10, opacity: "opacity-[0.08]", show: WIDE },
  // right margin (very wide screens)
  { Icon: IdCard, at: { top: "16%", right: inGutter(88) }, size: 88, dur: 19, delay: -8, rot: 12, opacity: "opacity-[0.10]", show: WIDE },
  { Icon: ClipboardCheck, at: { top: "50%", right: inGutter(66) }, size: 66, dur: 17, delay: -2, rot: -14, opacity: "opacity-[0.08]", show: WIDE },
  // inside the content box, in the space the layout leaves empty (two-column layout)
  { Icon: CalendarDays, at: { top: "11%", left: MID }, size: 64, dur: 20, delay: -4, rot: -10, opacity: "opacity-[0.09]", show: "hidden lg:block" },
  { Icon: IdCard, at: { top: "13%", right: `calc(${GUTTER} + 48px + 12rem)` }, size: 66, dur: 19, delay: -11, rot: 12, opacity: "opacity-[0.09]", show: "hidden lg:max-[1719px]:block" },
  // D-134: spots the user marked: above the badge, behind the headline / paragraph (fainter), copy↔card gap, under the ticks
  { Icon: BookOpen, at: { top: "13.5%", left: fromCopy(202) }, size: 56, dur: 20, delay: -6, rot: 8, opacity: "opacity-[0.08]", show: "hidden lg:block" },
  { Icon: BookMarked, at: { top: "33%", right: `calc(${GUTTER} + 48px + 34rem + 16px)` }, size: 64, dur: 23, delay: -12, rot: 6, opacity: "opacity-[0.09]", show: "hidden xl:block" },
  { Icon: NotebookPen, at: { top: "42%", left: fromCopy(4) }, size: 64, dur: 22, delay: -9, rot: -10, opacity: "opacity-[0.06]", show: "hidden lg:block" },
  { Icon: Library, at: { bottom: "1.75rem", left: fromCopy(62) }, size: 64, dur: 21, delay: -14, rot: -6, opacity: "opacity-[0.08]", show: "hidden lg:block" },
  // band under the content (hero bottom padding)
  { Icon: ScrollText, at: { bottom: "1.5rem", right: `calc(${GUTTER} + 48px + 3rem)` }, size: 72, dur: 24, delay: -10, rot: -6, opacity: "opacity-[0.09]", show: "hidden lg:block" },
  // phones / tablets: the two bottom corners
  { Icon: GraduationCap, at: { bottom: "1.25rem", left: "6%" }, size: 60, dur: 18, delay: -5, rot: -12, opacity: "opacity-[0.08]", show: "lg:hidden" },
  { Icon: IdCard, at: { bottom: "1.75rem", right: "6%" }, size: 56, dur: 19, delay: -11, rot: 12, opacity: "opacity-[0.08]", show: "lg:hidden" },
];

/** Sign-in side panel (tall, narrow): objects kept in the middle band, clear of the logo (top) and the text (bottom). */
const PANEL: Floater[] = [
  { Icon: GraduationCap, at: { top: "16%", left: "58%" }, size: 72, dur: 18, delay: 0, rot: -12, opacity: "opacity-[0.12]" },
  { Icon: IdCard, at: { top: "26%", left: "10%" }, size: 54, dur: 20, delay: -7, rot: 10, opacity: "opacity-[0.10]" },
  { Icon: PoundSterling, at: { top: "38%", left: "72%" }, size: 40, dur: 16, delay: -3, rot: 14, opacity: "opacity-[0.09]" },
  { Icon: BookOpen, at: { top: "44%", left: "30%" }, size: 50, dur: 22, delay: -11, rot: -6, opacity: "opacity-[0.08]", blur: true },
  { Icon: ClipboardCheck, at: { top: "8%", left: "84%" }, size: 38, dur: 17, delay: -5, rot: -14, opacity: "opacity-[0.08]" },
  { Icon: Award, at: { top: "30%", left: "84%" }, size: 36, dur: 21, delay: -9, rot: 8, opacity: "opacity-[0.07]" },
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
      {FLOATERS.map(({ Icon, at, size, dur, delay, rot, opacity, blur, show }, i) => (
        <span
          key={i}
          className={cn("hero-float absolute text-white", opacity, blur && "blur-[1.5px]", show)}
          style={{ ...at, animationDuration: `${dur}s`, animationDelay: `${delay}s`, ["--rot" as string]: `${rot}deg` }}
        >
          <Icon style={{ width: size, height: size }} strokeWidth={1.4} />
        </span>
      ))}
    </div>
  );
}
