import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const statusStyle: Record<string, string> = {
  ENROLLED: "bg-[#e7f5ee] text-ok",
  DEFERRED: "bg-[#fdf1e3] text-warn",
  WITHDRAWN: "bg-destructive/10 text-destructive",
  COMPLETED: "bg-registry-tint text-registry-deep",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge className={cn("capitalize", statusStyle[status])}>{status.toLowerCase()}</Badge>;
}

export function LateBadge({ by }: { by: string }) {
  return <Badge variant="destructive">Late by {by}</Badge>;
}

export function OverdueBadge({ days }: { days: number }) {
  return <Badge variant="destructive">Overdue {days} {days === 1 ? "day" : "days"}</Badge>;
}

const resultStyle: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  PUBLISHED: "bg-[#e7f5ee] text-ok",
  WITHHELD: "bg-[#fdf1e3] text-warn",
};

export function ResultBadge({ status }: { status: string }) {
  return <Badge className={cn("capitalize", resultStyle[status])}>{status.toLowerCase()}</Badge>;
}

export function ClassBadge({ value }: { value: string }) {
  const style: Record<string, string> = {
    // Distinction follows the panel: blue for staff, saffron for students (--band-distinction is re-mapped).
    Distinction: "bg-band-distinction/12 text-band-distinction [[data-panel=student]_&]:bg-saffron-tint [[data-panel=student]_&]:text-[#8a5300]",
    Merit: "bg-band-merit/12 text-band-merit",
    Pass: "bg-band-pass/12 text-band-pass",
    Fail: "bg-band-fail/10 text-band-fail",
  };
  return <Badge className={style[value]}>{value}</Badge>;
}
