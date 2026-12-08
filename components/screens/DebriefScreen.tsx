"use client";
import { useState } from "react";
import { useStore } from "@/store";
import { cn, scoreToGrade, xpToLevel, formatDuration } from "@/lib/utils";
import { Trophy, Flame, RotateCcw, Home, Loader2 } from "lucide-react";
import { TRAIT_OPTIONS } from "@/lib/traits";
import { beginSession } from "@/lib/session-client";

const TRAIT_LABELS: Record<string, string> = {
  ...Object.fromEntries(TRAIT_OPTIONS.map(t => [t.id, t.label])),
  pace: "Speaking pace",
  script_accuracy: "Script accuracy",
};

export function DebriefScreen() {
  const { debrief, totalXp, streakDays, setScreen } = useStore();
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const tryAgain = async () => {
    setRetrying(true); setRetryError(null);
    try { await beginSession(); }   // the old session is gone — start a fresh one with the same setup
    catch (e) { setRetryError(e instanceof Error ? e.message : String(e)); setRetrying(false); }
  };

  if (!debrief) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <button onClick={() => setScreen("home")} className="btn-primary">Back to Home</button>
      </div>
    );
  }

  const { traitScores = {}, moments = [], xpEarned = 50,
          turnCount = 0, durationMs = 0 } = debrief;
  const alignmentScore = debrief.alignmentScore ?? 0; // default only covers undefined, not null
  const spoke = turnCount > 0;
  const grade = spoke ? scoreToGrade(alignmentScore) : "—";
  const stats = debrief.stats;
  const { name: label, progress: progressPct } = xpToLevel(totalXp);
  const level = ["Wallflower","Small Talker","Conversationalist","Smooth Talker","Silver Tongue"].indexOf(label) + 1;

  const gradeColor = {
    "S": "text-yellow-400", "A": "text-green-400",
    "B": "text-blue-400",   "C": "text-orange-400",
    "D": "text-red-400",    "F": "text-red-600",
  }[grade] ?? "text-muted-foreground";

  return (
    <div className="min-h-screen flex flex-col px-4 py-8 max-w-lg mx-auto gap-6">
      {/* Header */}
      <div className="text-center">
        <p className="text-sm text-muted-foreground uppercase tracking-widest mb-2">Session Complete</p>
        <div className={cn("text-9xl font-black mb-1", gradeColor)}>{grade}</div>
        <p className="text-muted-foreground text-sm">
          {spoke ? `${alignmentScore.toFixed(0)}% overall · ` : "No speech recorded · "}{turnCount} turn{turnCount !== 1 ? "s" : ""} · {formatDuration(durationMs)}
        </p>
      </div>

      {/* Session stats */}
      {spoke && stats && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Pace", value: stats.avgWpm ? `${stats.avgWpm}` : "—", unit: stats.avgWpm ? "wpm" : "" },
            { label: "Fillers", value: `${stats.totalFillers}`, unit: `${stats.fillersPerTurn}/turn` },
            stats.scriptAccuracy !== null
              ? { label: "Script match", value: `${stats.scriptAccuracy}%`, unit: "" }
              : { label: "Avg pause", value: (stats.avgSilenceMs / 1000).toFixed(1), unit: "s" },
          ].map(t => (
            <div key={t.label} className="glass p-3 text-center">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{t.label}</p>
              <p className="text-xl font-bold font-mono mt-1">{t.value}<span className="text-xs text-muted-foreground font-sans ml-1">{t.unit}</span></p>
            </div>
          ))}
        </div>
      )}

      {/* XP earned */}
      <div className="glass p-4 flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
          <Trophy className="w-6 h-6 text-primary" />
        </div>
        <div className="flex-1">
          <p className="font-semibold">+{xpEarned} XP earned</p>
          <p className="text-xs text-muted-foreground">Level {level} · {label}</p>
          <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-1000"
              style={{ width: `${progressPct}%` }} />
          </div>
        </div>
        {streakDays > 1 && (
          <div className="flex items-center gap-1 text-orange-400">
            <Flame className="w-4 h-4" />
            <span className="text-sm font-bold">{streakDays}</span>
          </div>
        )}
      </div>

      {/* Trait scores */}
      {Object.keys(traitScores).length > 0 && (
        <div className="glass p-4 flex flex-col gap-3">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Trait Scores</p>
          {Object.entries(traitScores).map(([traitId, score]) => {
            const label = TRAIT_LABELS[traitId] ?? traitId.replace(/_/g, " ");
            const pct   = Math.round(score as number); // scores are already 0–100
            return (
              <div key={traitId}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="capitalize">{label}</span>
                  <span className={cn("font-mono font-bold",
                    pct >= 80 ? "text-green-400" : pct >= 50 ? "text-yellow-400" : "text-red-400")}>
                    {pct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div className={cn("h-full rounded-full transition-all duration-700",
                    pct >= 80 ? "bg-green-500" : pct >= 50 ? "bg-yellow-500" : "bg-red-500")}
                    style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Moments */}
      {moments.length > 0 && (
        <div className="glass p-4 flex flex-col gap-3">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Key Moments</p>
          {moments.map((m, i) => (
            <div key={i} className="flex gap-3 text-sm">
              <span className={cn("text-lg flex-shrink-0", m.type === "best" ? "text-green-400" : "text-orange-400")}>
                {m.type === "best" ? "✦" : "△"}
              </span>
              <div className="min-w-0">
                <p className="font-medium">{m.reason}</p>
                {m.snippet && <p className="text-muted-foreground leading-relaxed italic truncate">“{m.snippet}”</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {retryError && <p className="text-destructive text-sm glass p-3">{retryError}</p>}

      {/* Actions */}
      <div className="flex gap-3 mt-auto pt-4">
        <button onClick={tryAgain} disabled={retrying}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors font-medium disabled:opacity-50">
          {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
          Try Again
        </button>
        <button onClick={() => setScreen("home")}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium">
          <Home className="w-4 h-4" />
          Home
        </button>
      </div>
    </div>
  );
}
