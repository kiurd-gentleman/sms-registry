import { redirect } from "next/navigation";

/** D-162: the assistant is look-only, so nothing waits for a decision. Older decisions are in the Activity log. */
export default function DecisionsPage() {
  redirect("/staff/ai/activity");
}
