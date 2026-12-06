// Demo sign-in details: used by the seed to set passwords and by the sign-in pages' hint panel,
// so the two can never disagree. The hint only appears when DEMO_MODE="true".

export const DEMO_PASSWORDS = { staff: "registry-demo-2026", student: "password" } as const;

export const demoMode = () => process.env.DEMO_MODE === "true";

/** What each seeded account shows off, so a reviewer knows whom to sign in as. */
export const DEMO_NOTES: Record<string, string> = {
  "registry@example.edu": "Registry officer: enrols, takes payments, publishes",
  "module.leader@example.edu": "Module leader: marks coursework",
  "ayesha.rahman@student.example.edu": "Paid up, Distinction published",
  "daniel.okafor@student.example.edu": "60+ days overdue, result withheld",
  "priya.nair@student.example.edu": "Scholarship, reversed payment, mark of 40",
  "tom.fischer@student.example.edu": "Deferred: can't submit work",
  "lena.kowalski@student.example.edu": "Withdrawn, still owes fees",
  "marcus.chen@student.example.edu": "0–30 days overdue, marks still in draft",
  "sofia.martins@student.example.edu": "31–60 days overdue",
  "james.whitfield@student.example.edu": "Completed last year, £150 in credit",
};
