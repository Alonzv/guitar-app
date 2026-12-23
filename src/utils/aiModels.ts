// ── Model tiers ──────────────────────────────────────────────────────────────
// Every AI call in the app reads its model here, so a version bump is one edit.
//
//   reasoning — the long jobs where quality shows: cleaning up a transcription,
//               finding the chords under a tab.

export const AI_MODEL = {
  reasoning: 'claude-sonnet-5',
} as const;
