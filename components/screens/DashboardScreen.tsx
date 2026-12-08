"use client";
import { useMemo, useState } from "react";
import { ArrowLeft, Flame } from "lucide-react";
import { useStore, type SessionRecord } from "@/store";
import { cn, formatDuration, scoreToGrade } from "@/lib/utils";
import { LineChart, type Point } from "@/components/charts/LineChart";

const RANGES = [
  { id: 10, label: "Last 10" },
  { id: 30, label: "Last 30" },
  { id: 0, label: "All" },
] as const;

const MODE_LABEL: Record<SessionRecord["mode"], string> = { improv: "Improv", script: "Script", alter_ego: "Alter Ego" };

function dateLabel(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function avg(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function DashboardScreen() {
  const { history, streakDays, totalXp, setScreen } = useStore();
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>(10);

  const shown = useMemo(() => (range ? history.slice(-range) : history), [history, range]);
  const pts = (pick: (r: SessionRecord) => number | null): Point[] =>
    shown.map((r, i) => ({ x: i, y: pick(r), label: `${dateLabel(r.endedAt)} · ${r.scenarioTitle}` }));

  // Headline: average score of the last 5 sessions vs the 5 before
  const scores = history.map(h => h.score).filter((s): s is number => s !== null);
  const recent = avg(scores.slice(-5));
  const prior = avg(scores.slice(-10, -5));
  const delta = recent !== null && prior !== null ? Math.round(recent - prior) : null;
  const totalMs = history.reduce((s, h) => s + h.durationMs, 0);

  if (history.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 flex flex-col gap-6 page-enter">
        <Header onBack={() => setScreen("home")} />
        <div className="glass p-8 text-center flex flex-col items-center gap-3">
          <p className="font-semibold">No sessions yet</p>
          <p className="text-sm text-muted-foreground max-w-xs">
            Finish a practice session and your score, pace, filler words and pauses will be tracked here.
          </p>
          <button onClick={() => setScreen("home")} className="mt-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
            Start practising
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 flex flex-col gap-6 page-enter">
      <Header onBack={() => setScreen("home")} />

      {/* Stat tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile label="Sessions" value={`${history.length}`} />
        <Tile label="Practice time" value={formatDuration(totalMs)} />
        <Tile label="Streak" value={`${streakDays} day${streakDays === 1 ? "" : "s"}`}
          icon={streakDays > 0 ? <Flame className="w-3.5 h-3.5 text-streak" aria-hidden /> : null} />
        <Tile label="Avg score (last 5)" value={recent !== null ? `${Math.round(recent)}` : "—"}
          delta={delta !== null ? { value: delta, note: "vs previous 5" } : undefined} />
      </div>

      {/* Range filter */}
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Trends</p>
        <div className="flex gap-1" role="group" aria-label="Range">
          {RANGES.map(r => (
            <button key={r.id} onClick={() => setRange(r.id)} aria-pressed={range === r.id}
              className={cn("px-2.5 py-1 rounded-full text-xs border transition-colors",
                range === r.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40")}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Small multiples — one measure per chart, never a second axis */}
      <div className="grid sm:grid-cols-2 gap-3">
        <LineChart title="Overall score" subtitle="Higher is better" points={pts(r => r.score)} yMin={0} yMax={100} />
        <LineChart title="Speaking pace" subtitle="Words per minute" unit=" wpm" points={pts(r => r.stats.avgWpm)}
          band={{ from: 120, to: 160, label: "ideal 120–160" }} />
        <LineChart title="Filler words" subtitle="Per turn — lower is better" points={pts(r => r.stats.fillersPerTurn)}
          yMin={0} format={v => v.toFixed(1)} />
        <LineChart title="Pause before speaking" subtitle="Average seconds — comfort with silence" unit="s"
          points={pts(r => (r.stats.avgSilenceMs ? r.stats.avgSilenceMs / 1000 : null))} yMin={0} format={v => v.toFixed(1)} />
      </div>

      {/* Recent sessions */}
      <div className="glass p-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">Recent sessions</p>
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="text-left font-normal pb-2">Session</th>
              <th className="text-right font-normal pb-2">Grade</th>
              <th className="text-right font-normal pb-2 hidden sm:table-cell">Pace</th>
              <th className="text-right font-normal pb-2">XP</th>
            </tr>
          </thead>
          <tbody>
            {[...history].reverse().slice(0, 12).map(h => (
              <tr key={h.id} className="border-t border-border/50">
                <td className="py-2">
                  <p className="font-medium truncate max-w-[12rem] sm:max-w-xs">{h.scenarioTitle}</p>
                  <p className="text-xs text-muted-foreground">{dateLabel(h.endedAt)} · {MODE_LABEL[h.mode]} · {formatDuration(h.durationMs)}</p>
                </td>
                <td className="text-right font-mono font-semibold">{h.score !== null ? scoreToGrade(h.score) : "—"}</td>
                <td className="text-right font-mono text-muted-foreground hidden sm:table-cell">{h.stats.avgWpm ?? "—"}</td>
                <td className="text-right font-mono text-muted-foreground">+{h.xpEarned}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Progress is stored in this browser · {totalXp} XP total
      </p>
    </div>
  );
}

function Header({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button onClick={onBack} aria-label="Back" className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
        <ArrowLeft className="w-5 h-5" />
      </button>
      <h2 className="text-xl font-bold">Your progress</h2>
    </div>
  );
}

function Tile({ label, value, delta, icon }: {
  label: string; value: string; icon?: React.ReactNode;
  delta?: { value: number; note: string };
}) {
  return (
    <div className="glass p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold mt-0.5 flex items-center gap-1">{icon}{value}</p>
      {delta && (
        <p className="text-[11px] text-muted-foreground mt-0.5">
          <span className={cn("font-medium", delta.value > 0 ? "text-success" : delta.value < 0 ? "text-destructive" : "")}>
            {delta.value > 0 ? "▲ +" : delta.value < 0 ? "▼ " : ""}{delta.value}
          </span>{" "}{delta.note}
        </p>
      )}
    </div>
  );
}
