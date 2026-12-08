"use client";
import { useStore } from "@/store";
import { cn, scoreToGrade, xpToLevel, formatDuration } from "@/lib/utils";
import { Trophy, Flame, RotateCcw, Home } from "lucide-react";

export function DebriefScreen() {
  const { debrief, totalXp, streakDays, setScreen } = useStore();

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
  const grade = scoreToGrade(alignmentScore);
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
          {alignmentScore.toFixed(0)}% alignment · {turnCount} turn{turnCount !== 1 ? "s" : ""} · {formatDuration(durationMs)}
        </p>
      </div>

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
            const label = traitId.replace(/_/g, " ");
            const pct   = Math.round((score as number) * 100);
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
          {moments.map((m: any, i: number) => (
            <div key={i} className="flex gap-3 text-sm">
              <span className={cn("text-lg flex-shrink-0", m.type === "strength" ? "text-green-400" : "text-orange-400")}>
                {m.type === "strength" ? "✦" : "△"}
              </span>
              <p className="text-muted-foreground leading-relaxed">{m.text}</p>
            </div>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3 mt-auto pt-4">
        <button onClick={() => setScreen("pre-session")}
          className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors font-medium">
          <RotateCcw className="w-4 h-4" />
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
