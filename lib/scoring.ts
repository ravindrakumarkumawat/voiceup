/**
 * Session scoring — runs synchronously after session ends (~200ms).
 * No background worker needed.
 */
import type { TurnMetric } from "./redis";

export interface TraitScore {
  id: string;
  score: number; // 0-100
}

export interface Moment {
  type: "best" | "worst";
  reason: string;
  turnIndex: number;
  snippet: string;
}

export interface DebriefResult {
  alignmentScore: number | null;
  traitScores: Record<string, number>;
  moments: Moment[];
  xpEarned: number;
}

const TRAIT_SCORERS: Record<
  string,
  (turns: TurnMetric[]) => number
> = {
  silence_tolerance: (turns) => {
    const userTurns = turns.filter(t => t.role === "user" && t.silenceBeforeMs > 0);
    if (!userTurns.length) return 50;
    const avg = userTurns.reduce((s, t) => s + t.silenceBeforeMs, 0) / userTurns.length;
    // >2s silence = 100, <0.5s = 0
    return Math.min(100, Math.round((avg / 2000) * 100));
  },

  filler_word_reduction: (turns) => {
    const userTurns = turns.filter(t => t.role === "user");
    if (!userTurns.length) return 50;
    const totalFillers = userTurns.reduce((s, t) => s + t.fillerCount, 0);
    const totalTurns = userTurns.length;
    const avgFillers = totalFillers / totalTurns;
    // 0 fillers/turn = 100, 3+ = 0
    return Math.max(0, Math.round(100 - (avgFillers / 3) * 100));
  },

  sentence_completion: (turns) => {
    // Proxy: wpm variance — consistent WPM = more deliberate
    const wpms = turns
      .filter(t => t.role === "user" && t.wpm !== null)
      .map(t => t.wpm!);
    if (wpms.length < 2) return 50;
    const avg = wpms.reduce((a, b) => a + b, 0) / wpms.length;
    const variance = wpms.reduce((s, w) => s + Math.pow(w - avg, 2), 0) / wpms.length;
    // Low variance = consistent = 100, high variance = 0
    return Math.max(0, Math.min(100, Math.round(100 - variance / 10)));
  },
};

export function scoreSession(
  turns: TurnMetric[],
  traitIds: string[],
): DebriefResult {
  const traitScores: Record<string, number> = {};

  for (const id of traitIds) {
    const scorer = TRAIT_SCORERS[id];
    traitScores[id] = scorer ? scorer(turns) : 50;
  }

  const scores = Object.values(traitScores);
  const alignmentScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;

  // Detect moments
  const userTurns = turns.filter(t => t.role === "user");
  const moments: Moment[] = [];

  // Worst: highest filler turn
  const worstFiller = userTurns.reduce(
    (worst, t, i) => (t.fillerCount > (worst?.fillerCount ?? -1) ? { ...t, i } : worst),
    null as (TurnMetric & { i: number }) | null,
  );
  if (worstFiller && worstFiller.fillerCount > 0) {
    moments.push({
      type: "worst",
      reason: `${worstFiller.fillerCount} filler word${worstFiller.fillerCount !== 1 ? "s" : ""}`,
      turnIndex: worstFiller.i,
      snippet: worstFiller.text.slice(0, 80),
    });
  }

  // Best: longest silence held before speaking
  const bestSilence = userTurns.reduce(
    (best, t, i) => (t.silenceBeforeMs > (best?.silenceBeforeMs ?? 0) ? { ...t, i } : best),
    null as (TurnMetric & { i: number }) | null,
  );
  if (bestSilence && bestSilence.silenceBeforeMs > 1500) {
    moments.push({
      type: "best",
      reason: `Held ${(bestSilence.silenceBeforeMs / 1000).toFixed(1)}s silence`,
      turnIndex: bestSilence.i,
      snippet: bestSilence.text.slice(0, 80),
    });
  }

  // XP: base 50 + alignment bonus
  const xpEarned = Math.round(50 + (alignmentScore ?? 0) * 0.45);

  return { alignmentScore, traitScores, moments, xpEarned };
}
