// Agentic UI settings (D-082, D-087). The app works without an API key: the panel opens, history and
// decisions still work, only asking new questions is switched off.
export const aiConfig = {
  model: process.env.AI_MODEL ?? "claude-opus-5-5",
  /** Most hand-offs from the coordinator to specialist agents per question. */
  maxHandoffs: 6,
  /** Most model turns per specialist (each turn may look several things up). */
  maxSpecialistTurns: 8,
  /** Most model turns for the coordinator. */
  maxCoordinatorTurns: 10,
  /** Longest tool result sent back to the model, in characters. Keeps context (and cost) small. */
  maxToolResultChars: 12_000,
  /** Questions per staff member per hour. */
  runsPerHour: 30,
};

export type AiStatus = { enabled: true; model: string } | { enabled: false; why: string };

export function aiStatus(): AiStatus {
  if (process.env.AI_ENABLED === "false") return { enabled: false, why: "Switched off by the administrator (AI_ENABLED=false)." };
  if (!process.env.ANTHROPIC_API_KEY) return { enabled: false, why: "No AI key is set up on the server (ANTHROPIC_API_KEY)." };
  return { enabled: true, model: aiConfig.model };
}
