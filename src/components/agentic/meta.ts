// Agent identity (D-084): one colour each, used only for identity, never decoration.
export const AGENT_META: Record<string, { name: string; letter: string; fg: string; bg: string }> = {
  coordinator: { name: "Coordinator", letter: "C", fg: "text-ag-o", bg: "bg-ag-o-soft" },
  students: { name: "Students", letter: "S", fg: "text-ag-s", bg: "bg-ag-s-soft" },
  fees: { name: "Fees", letter: "F", fg: "text-ag-f", bg: "bg-ag-f-soft" },
  assessments: { name: "Assessments", letter: "A", fg: "text-ag-a", bg: "bg-ag-a-soft" },
  results: { name: "Results", letter: "R", fg: "text-ag-r", bg: "bg-ag-r-soft" },
};

export const STATE_META = {
  working: { label: "Working on it", icon: "…", fg: "text-ag-accent", bg: "bg-ag-accent-soft" },
  need: { label: "Needs your decision", icon: "!", fg: "text-ag-warn", bg: "bg-ag-warn-soft" },
  done: { label: "Answered", icon: "✓", fg: "text-ag-ok", bg: "bg-ag-ok-soft" },
  fail: { label: "Couldn't finish", icon: "–", fg: "text-ag-bad", bg: "bg-ag-bad-soft" },
} as const;

export const DECISION_META = {
  PENDING: { label: "Waiting", icon: "!", fg: "text-ag-warn", bg: "bg-ag-warn-soft" },
  APPROVED: { label: "Approved", icon: "✓", fg: "text-ag-ok", bg: "bg-ag-ok-soft" },
  REJECTED: { label: "Not changed", icon: "–", fg: "text-ag-text", bg: "bg-ag-sunken" },
  FAILED: { label: "Approved, but stopped by the registry", icon: "!", fg: "text-ag-bad", bg: "bg-ag-bad-soft" },
} as const;
