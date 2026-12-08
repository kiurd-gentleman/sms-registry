// Demo sign-in details: used by the seed to set passwords and by the sign-in pages' hint panel,
// so the two can never disagree. The hint only appears when DEMO_MODE="true".

export const DEMO_PASSWORDS = { staff: "password", student: "password" } as const;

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
  "ethan.walsh@student.example.edu": "Returned cheque reversed, then repaid; late hand-in",
  "mohammed.alfarsi@student.example.edu": "£2,000 bursary off the fee",
  "grace.thompson@student.example.edu": "Paid nothing, 60+ days overdue, result withheld",
  "lucas.moreau@student.example.edu": "Part-paid, result published with overdue warning",
  "kwame.mensah@student.example.edu": "Withdrawn (transferred), nothing owed",
  "chloe.dubois@student.example.edu": "Deferred: past-due fee on hold, not overdue",
  "fatima.zahra@student.example.edu": "0–30 days overdue, grade in draft",
  "jonas.berg@student.example.edu": "60+ days overdue, result withheld",
  "emily.carter@student.example.edu": "Mark 35 = Fail, published",
  "santiago.ruiz@student.example.edu": "31–60 days overdue, late hand-in, published with warning",
  "liam.oconnor@student.example.edu": "Result withheld for academic misconduct",
  "zara.hussain@student.example.edu": "Sponsor-paid, industry discount, Distinction",
  "viktor.petrov@student.example.edu": "Withdrawn, still owes, non-submission",
  "sophie.laurent@student.example.edu": "Completed last year with 2 installments unpaid",
  "charlotte.hughes@student.example.edu": "Completed last year, paid in full",
  "benjamin.adeyemi@student.example.edu": "Completed last year, paid in full",
  "oliver.bennett@student.example.edu": "On time, Merit published",
  "amara.okonkwo@student.example.edu": "Resubmitted (2 versions), Distinction + a draft grade",
  "hannah.lee@student.example.edu": "Distinction published, next grade in draft",
  "isabella.romano@student.example.edu": "Non-submission recorded and published",
  "rachel.goldberg@student.example.edu": "Submitted early for the next deadline, Merit",
  "arjun.mehta@student.example.edu": "Early resubmission, Distinction published",
  "mei.lin.tan@student.example.edu": "Data Science, Distinction published",
  "noah.schmidt@student.example.edu": "Data Science, Merit published",
  "aisha.bello@student.example.edu": "0–30 days overdue, grade in draft",
};
