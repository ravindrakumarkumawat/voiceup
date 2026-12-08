"use client";
import { useMemo, useState } from "react";
import { Flame, Zap, Clock, Hash, TrendingUp, TrendingDown, Mic, ChevronRight } from "lucide-react";
import { useStore, type SessionRecord } from "@/store";
import { cn, formatDuration, scoreToGrade, xpToLevel } from "@/lib/utils";
import { SCENARIOS } from "@/lib/scenarios";
import { personaStyle } from "@/lib/persona-style";
import { LineChart, type Point } from "@/components/charts/LineChart";
import { PageHeader } from "@/components/ui/PageHeader";
import { PersonaAvatar } from "@/components/ui/PersonaAvatar";
import { Orb } from "@/components/ui/Orb";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { AvatarStudio } from "@/components/ui/AvatarStudio";

const RANGES = [
  { id: 10, label: "10" },
  { id: 30, label: "30" },
  { id: 0, label: "All" },
] as const;

const LEVELS = ["Wallflower", "Small Talker", "Conversationalist", "Smooth Talker", "Silver Tongue"];
const MODE_LABEL: Record<SessionRecord["mode"], string> = { improv: "Improv", script: "Script", alter_ego: "Alter Ego" };
const scenarioById = new Map(SCENARIOS.map(s => [s.id, s]));

function dateLabel(ts: number): string {
  const d = new Date(ts), today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function DashboardScreen() {
  const { history, streakDays, totalXp, setScreen, setSelectedScenario, setSelectedMode } = useStore();
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>(10);
  const [studio, setStudio] = useState(false);

  const shown = useMemo(() => (range ? history.slice(-range) : history), [history, range]);
  const pts = (pick: (r: SessionRecord) => number | null): Point[] =>
    shown.map((r, i) => ({ x: i, y: pick(r), label: `${dateLabel(r.endedAt)} · ${r.scenarioTitle}` }));

  const level = xpToLevel(totalXp);
  const levelNum = LEVELS.indexOf(level.name) + 1;
  const scores = history.map(h => h.score).filter((s): s is number => s !== null);
  const recent = avg(scores.slice(-5));
  const prior = avg(scores.slice(-10, -5));
  const delta = recent !== null && prior !== null ? Math.round(recent - prior) : null;
  const best = scores.length ? Math.max(...scores) : null;
  const totalMs = history.reduce((s, h) => s + h.durationMs, 0);

  // Per-persona summary + a suggestion for who to try next
  const byPersona = useMemo(() => {
    const m = new Map<string, { count: number; best: number | null }>();
    for (const h of history) {
      const cur = m.get(h.scenarioId) ?? { count: 0, best: null };
      cur.count++;
      if (h.score !== null) cur.best = Math.max(cur.best ?? 0, h.score);
      m.set(h.scenarioId, cur);
    }
    return [...m.entries()].map(([id, v]) => ({ scenario: scenarioById.get(id), ...v }))
      .filter(x => x.scenario).sort((a, b) => b.count - a.count);
  }, [history]);
  const tryNext = SCENARIOS.find(s => !byPersona.some(p => p.scenario?.id === s.id));

  const goTalk = (id?: string) => {
    const s = id ? scenarioById.get(id) : undefined;
    if (s) { setSelectedScenario(s); setSelectedMode("improv"); }
    setScreen("home");
  };

  const rangeControl = history.length > 0 && (
    <div className="flex p-0.5 rounded-full bg-white/5 border border-white/10" role="group" aria-label="Sessions shown">
      {RANGES.map(r => (
        <button key={r.id} onClick={() => setRange(r.id)} aria-pressed={range === r.id}
          className={cn("px-3 py-1 rounded-full text-xs font-medium transition-colors",
            range === r.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {r.label}
        </button>
      ))}
    </div>
  );

  if (history.length === 0) {
    return (
      <div className="min-h-screen hero-glow">
        <PageHeader title="Your progress" onBack={() => setScreen("home")} />
        <div className="max-w-3xl mx-auto px-4 py-16 flex flex-col items-center text-center gap-6">
          <Orb state="idle" from="#8b5cf6" to="#ec4899" size={200}>
            <UserAvatar size={104} badge />
          </Orb>
          <div>
            <h2 className="text-2xl font-bold">Your progress starts with one conversation</h2>
            <p className="text-muted-foreground mt-2 max-w-md">
              Finish a session and we&apos;ll track your score, speaking pace, filler words and pauses here — session by session.
            </p>
          </div>
          <button onClick={() => goTalk()}
            className="flex items-center gap-2 rounded-full px-6 py-3 font-semibold text-white bg-gradient-to-r from-primary to-pink-500 shadow-lg">
            <Mic className="w-4 h-4" />Start your first conversation
          </button>
          <section className="glass p-5 w-full text-left mt-4">
            <AvatarStudio />
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen hero-glow">
      <PageHeader title="Your progress" subtitle={`${history.length} session${history.length === 1 ? "" : "s"} · saved in this browser`}
        onBack={() => setScreen("home")} right={rangeControl} />

      <div className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
        {/* ── Level hero ─────────────────────────────────────────── */}
        <section className="glass p-5 flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <button onClick={() => setStudio(o => !o)} title="Customise your avatar" className="rounded-full hover:scale-105 transition-transform">
              <UserAvatar size={64} badge />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground">Level {levelNum}</p>
              <p className="text-xl font-bold">{level.name}</p>
              <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-level to-xp" style={{ width: `${level.progress}%` }} />
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">
                {totalXp} XP{levelNum < LEVELS.length ? ` · ${level.nextXp - totalXp} to ${LEVELS[levelNum]}` : " · max level"}
                <span className="mx-1.5">·</span>
                <button onClick={() => setStudio(o => !o)} className="text-primary hover:underline">{studio ? "Done" : "Customise avatar"}</button>
              </p>
            </div>
          </div>
          <div className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 border",
            streakDays > 0 ? "border-streak/30 bg-streak/10" : "border-white/10 bg-white/5")}>
            <Flame className={cn("w-7 h-7", streakDays > 0 ? "text-streak" : "text-muted-foreground")} />
            <div>
              <p className="text-2xl font-bold leading-none">{streakDays}</p>
              <p className="text-xs text-muted-foreground mt-1">day streak</p>
            </div>
          </div>
        </section>

        {studio && (
          <section className="glass p-5 -mt-3">
            <AvatarStudio />
          </section>
        )}

        {/* ── Stat tiles ─────────────────────────────────────────── */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Tile icon={Hash} label="Sessions" value={`${history.length}`} />
          <Tile icon={Clock} label="Practice time" value={formatDuration(totalMs)} />
          <Tile icon={Zap} label="Avg score (last 5)" value={recent !== null ? `${Math.round(recent)}` : "—"}
            delta={delta !== null ? delta : undefined} />
          <Tile icon={TrendingUp} label="Best grade" value={best !== null ? scoreToGrade(best) : "—"} sub={best !== null ? `${best} / 100` : undefined} />
        </section>

        {/* ── Trends ─────────────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Trends <span className="font-normal text-muted-foreground">· {range ? `last ${Math.min(range, history.length)}` : "all"} sessions</span></h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <LineChart title="Overall score" subtitle="Higher is better" points={pts(r => r.score)} yMin={0} yMax={100} />
            <LineChart title="Speaking pace" subtitle="Words per minute" unit=" wpm" points={pts(r => r.stats.avgWpm)}
              band={{ from: 120, to: 160, label: "ideal 120–160" }} />
            <LineChart title="Filler words" subtitle="Per turn — lower is better" points={pts(r => r.stats.fillersPerTurn)}
              yMin={0} format={v => v.toFixed(1)} />
            <LineChart title="Pause before speaking" subtitle="Average seconds — comfort with silence" unit="s"
              points={pts(r => (r.stats.avgSilenceMs ? r.stats.avgSilenceMs / 1000 : null))} yMin={0} format={v => v.toFixed(1)} />
          </div>
        </section>

        {/* ── Personas ───────────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Practised with</h2>
          <div className="flex flex-wrap gap-2">
            {byPersona.map(p => (
              <button key={p.scenario!.id} onClick={() => goTalk(p.scenario!.id)}
                className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] pl-2 pr-4 py-2 flex-shrink-0 transition-colors text-left">
                <PersonaAvatar name={p.scenario!.personaName} size={34} />
                <div>
                  <p className="text-sm font-medium leading-tight">{p.scenario!.personaName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {p.count}× · best {p.best !== null ? scoreToGrade(p.best) : "—"}
                  </p>
                </div>
              </button>
            ))}
            {tryNext && (
              <button onClick={() => goTalk(tryNext.id)}
                className="flex items-center gap-2.5 rounded-2xl border border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 pl-2 pr-3 py-2 flex-shrink-0 transition-colors text-left">
                <PersonaAvatar name={tryNext.personaName} size={34} />
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-primary">Try next</p>
                  <p className="text-sm font-medium leading-tight">{tryNext.personaName} · {tryNext.title}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-primary" />
              </button>
            )}
          </div>
        </section>

        {/* ── Recent sessions ────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Recent sessions</h2>
          <div className="glass divide-y divide-white/5 overflow-hidden">
            {[...history].reverse().slice(0, 12).map(h => {
              const sc = scenarioById.get(h.scenarioId);
              const c = personaStyle(sc?.personaName);
              const grade = h.score !== null ? scoreToGrade(h.score) : "—";
              return (
                <div key={h.id} className="flex items-center gap-3 px-4 py-3">
                  <PersonaAvatar name={sc?.personaName ?? "?"} size={36} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{h.scenarioTitle}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {dateLabel(h.endedAt)} · {MODE_LABEL[h.mode]} · {formatDuration(h.durationMs)}
                      {h.stats.avgWpm ? ` · ${h.stats.avgWpm} wpm` : ""}
                    </p>
                  </div>
                  <span className="text-xs text-xp font-mono hidden sm:block">+{h.xpEarned} XP</span>
                  <span className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm text-white flex-shrink-0"
                    style={{ background: `linear-gradient(145deg, ${c.from}, ${c.to})` }}
                    title={h.score !== null ? `${h.score} / 100` : undefined}>
                    {grade}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, delta }: {
  icon: typeof Hash; label: string; value: string; sub?: string; delta?: number;
}) {
  return (
    <div className="glass p-4 min-w-0">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground truncate"><Icon className="w-3.5 h-3.5 flex-shrink-0" />{label}</p>
      <p className="text-2xl font-bold mt-1.5 tracking-tight">{value}</p>
      {delta !== undefined ? (
        <p className={cn("text-xs mt-0.5 flex items-center gap-1", delta > 0 ? "text-success" : delta < 0 ? "text-warn" : "text-muted-foreground")}>
          {delta > 0 ? <TrendingUp className="w-3 h-3" /> : delta < 0 ? <TrendingDown className="w-3 h-3" /> : null}
          {delta > 0 ? `+${delta}` : delta} vs previous 5
        </p>
      ) : sub ? <p className="text-xs text-muted-foreground mt-0.5">{sub}</p> : null}
    </div>
  );
}
