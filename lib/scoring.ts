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

/** Per-session aggregates — feed the progress dashboard */
export interface SessionStats {
  userTurns: number;
  avgWpm: number | null;
  totalFillers: number;
  fillersPerTurn: number;
  avgSilenceMs: number;
  scriptAccuracy: number | null;
}

/** Traits used for the overall score when the session has none (Improv) */
export const GENERAL_TRAITS = ["filler_word_reduction", "pace", "silence_tolerance"];

export interface DebriefResult {
  stats: SessionStats;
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

  // Conversational pace: 120–160 wpm is ideal; 80 or 220 scores 0
  pace: (turns) => {
    const wpms = turns.filter(t => t.role === "user" && t.wpm !== null).map(t => t.wpm!);
    if (!wpms.length) return 50;
    const avg = wpms.reduce((a, b) => a + b, 0) / wpms.length;
    if (avg >= 120 && avg <= 160) return 100;
    const off = avg < 120 ? 120 - avg : avg - 160;
    return Math.max(0, Math.round(100 - (off / 60) * 100));
  },

  follow_up_questions: (turns) => {
    const user = turns.filter(t => t.role === "user");
    if (!user.length) return 50;
    const asked = user.filter(t => t.text.includes("?")).length;
    // Asking in half or more of your turns = 100
    return Math.min(100, Math.round((asked / user.length) * 200));
  },

  no_over_explaining: (turns) => {
    const user = turns.filter(t => t.role === "user");
    if (!user.length) return 50;
    const avgWords = user.reduce((s, t) => s + t.text.trim().split(/\s+/).length, 0) / user.length;
    // ≤40 words/turn = 100, ≥120 = 0
    return Math.max(0, Math.min(100, Math.round(100 - ((avgWords - 40) / 80) * 100)));
  },

  confident_opener: (turns) => {
    const first = turns.find(t => t.role === "user");
    if (!first) return 50;
    const words = first.text.trim().split(/\s+/).length;
    let score = 100 - first.fillerCount * 25;
    if (words < 4) score -= 30; // a one-word mumble isn't a confident opener
    return Math.max(0, Math.min(100, score));
  },

  script_accuracy: (turns) => {
    const scored = turns.filter(t => t.role === "user" && typeof t.accuracy === "number");
    if (!scored.length) return 50;
    return Math.round(scored.reduce((s, t) => s + t.accuracy!, 0) / scored.length);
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
  // Improv has no chosen traits — score general communication instead of returning null (an "F")
  const ids = traitIds.length ? traitIds : GENERAL_TRAITS;

  for (const id of ids) {
    const scorer = TRAIT_SCORERS[id];
    traitScores[id] = scorer ? scorer(turns) : 50;
  }

  // Average over the id list, so an id listed twice carries double weight
  const scores = ids.map(id => traitScores[id]);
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
  // Script mode: best/worst delivered lines
  const scriptTurns = userTurns.filter(t => typeof t.accuracy === "number");
  if (scriptTurns.length) {
    const best = scriptTurns.reduce((a, b) => (b.accuracy! > a.accuracy! ? b : a));
    const worst = scriptTurns.reduce((a, b) => (b.accuracy! < a.accuracy! ? b : a));
    if (best.accuracy! >= 85) moments.push({
      type: "best", reason: `${best.accuracy}% match to the script`,
      turnIndex: userTurns.indexOf(best), snippet: best.text.slice(0, 80),
    });
    if (worst !== best && worst.accuracy! < 70) moments.push({
      type: "worst", reason: `${worst.accuracy}% match — the line was: "${(worst.expected ?? "").slice(0, 80)}"`,
      turnIndex: userTurns.indexOf(worst), snippet: worst.text.slice(0, 80),
    });
  }

  const xpEarned = Math.round(50 + (alignmentScore ?? 0) * 0.45);

  // Aggregates for the progress dashboard
  const wpms = userTurns.filter(t => t.wpm !== null).map(t => t.wpm!);
  const totalFillers = userTurns.reduce((s, t) => s + t.fillerCount, 0);
  const silences = userTurns.filter(t => t.silenceBeforeMs > 0).map(t => t.silenceBeforeMs);
  const stats: SessionStats = {
    userTurns: userTurns.length,
    avgWpm: wpms.length ? Math.round(wpms.reduce((a, b) => a + b, 0) / wpms.length) : null,
    totalFillers,
    fillersPerTurn: userTurns.length ? +(totalFillers / userTurns.length).toFixed(2) : 0,
    avgSilenceMs: silences.length ? Math.round(silences.reduce((a, b) => a + b, 0) / silences.length) : 0,
    scriptAccuracy: scriptTurns.length
      ? Math.round(scriptTurns.reduce((s, t) => s + t.accuracy!, 0) / scriptTurns.length) : null,
  };

  return { stats, alignmentScore, traitScores, moments, xpEarned };
}
