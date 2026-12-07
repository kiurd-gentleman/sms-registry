// Agentic UI settings (D-082, D-087). The app works without an AI connection: the panel opens, history and
// decisions still work, only asking new questions is switched off.
export const aiConfig = {
  model: process.env.AI_MODEL ?? "claude-opus-5-5",
  /** Codex model (D-144). Unset = Codex's own default for the signed-in account. */
  codexModel: process.env.AI_CODEX_MODEL || undefined,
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

// Whether asking is on, and through which connection (API key or Claude Code): see server/ai/connection.ts (D-093).
