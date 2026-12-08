"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/store";
import { cn, scoreToGrade, xpToLevel, formatDuration } from "@/lib/utils";
import { Flame, RotateCcw, Home, Loader2, Zap, BarChart3, Sparkles, Target, Gauge, MessageCircleWarning, Timer, FileText, TrendingUp, TrendingDown } from "lucide-react";
import { TRAIT_OPTIONS } from "@/lib/traits";
import { beginSession } from "@/lib/session-client";
import { personaStyle } from "@/lib/persona-style";
import { PersonaAvatar } from "@/components/ui/PersonaAvatar";
import { UserAvatar } from "@/components/ui/UserAvatar";

const TRAIT_LABELS: Record<string, string> = {
  ...Object.fromEntries(TRAIT_OPTIONS.map(t => [t.id, t.label])),
  pace: "Speaking pace",
  script_accuracy: "Script accuracy",
};

const LEVELS = ["Wallflower", "Small Talker", "Conversationalist", "Smooth Talker", "Silver Tongue"];

const GRADE_LINE: Record<string, string> = {
  S: "Outstanding — that sounded like a natural.",
  A: "Great conversation. Small polish left.",
  B: "Solid. A couple of habits to tighten up.",
  C: "Good start — keep practising the basics.",
  D: "Getting there. Focus on one thing next time.",
  F: "Tough one. Try an easier persona and build up.",
};

/** Plain-language verdicts so numbers mean something */
function paceNote(wpm: number | null) {
  if (wpm === null) return { text: "Not enough speech", tone: "neutral" as const };
  if (wpm < 100) return { text: "A little slow", tone: "warn" as const };
  if (wpm < 120) return { text: "Just under ideal (120–160)", tone: "ok" as const };
  if (wpm <= 160) return { text: "Ideal range", tone: "good" as const };
  if (wpm <= 185) return { text: "A touch fast", tone: "ok" as const };
  return { text: "Too fast — slow down", tone: "warn" as const };
}
function fillerNote(perTurn: number) {
  if (perTurn === 0) return { text: "Clean — no fillers", tone: "good" as const };
  if (perTurn < 1) return { text: "Occasional", tone: "ok" as const };
  return { text: "Frequent — pause instead", tone: "warn" as const };
}
function pauseNote(s: number) {
  if (s === 0) return { text: "—", tone: "neutral" as const };
  if (s < 0.8) return { text: "Quick to jump in", tone: "ok" as const };
  if (s <= 4) return { text: "Comfortable with silence", tone: "good" as const };
  return { text: "Long hesitations", tone: "warn" as const };
}
function accuracyNote(a: number) {
  if (a >= 90) return { text: "Word-perfect", tone: "good" as const };
  if (a >= 70) return { text: "Close to the script", tone: "ok" as const };
  return { text: "Drifting from the lines", tone: "warn" as const };
}
const TONE = { good: "text-success", ok: "text-foreground/80", warn: "text-warn", neutral: "text-muted-foreground" };

/**
 * Session results. Rendered inside the conversation screen as a slide-up panel —
 * not a separate screen — so the flow is just Home → Conversation.
 */
export function DebriefView() {
  const { debrief, totalXp, streakDays, setScreen, clearSession, selectedScenario, selectedMode, history, activeScript } = useStore();
  const leave = (to: "home" | "dashboard") => { clearSession(); setScreen(to); };
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);   // drives the score ring / bars fill animation
  useEffect(() => { const t = setTimeout(() => setShown(true), 60); return () => clearTimeout(t); }, []);

  const tryAgain = async () => {
    setRetrying(true); setRetryError(null);
    try { await beginSession(); }   // new session id → the conversation screen remounts fresh
    catch (e) { setRetryError(e instanceof Error ? e.message : String(e)); setRetrying(false); }
  };

  if (!debrief) {
    return (
      <div className="flex-1 py-16 flex items-center justify-center">
        <button onClick={() => leave("home")} className="px-5 py-2.5 rounded-full bg-primary text-primary-foreground font-medium">Back to Home</button>
      </div>
    );
  }

  const { traitScores = {}, moments = [], xpEarned = 0, turnCount = 0, durationMs = 0, stats } = debrief;
  const score = Math.round(debrief.alignmentScore ?? 0);
  const spoke = turnCount > 0;
  const grade = spoke ? scoreToGrade(score) : "—";
  const name = selectedScenario?.personaName ?? "AI";
  const colors = personaStyle(selectedScenario?.personaName);
  const subject = selectedMode === "script" ? (activeScript?.title ?? "Script") : selectedScenario?.title;

  // Level-up detection: compare level before and after this session's XP
  const now = xpToLevel(totalXp);
  const before = xpToLevel(Math.max(0, totalXp - xpEarned));
  const leveledUp = spoke && now.name !== before.name;
  const levelNum = LEVELS.indexOf(now.name) + 1;

  // Compare with the previous session of the same scenario + mode
  const current = history[history.length - 1];
  const previous = [...history].slice(0, -1).reverse()
    .find(h => h.scenarioId === current?.scenarioId && h.mode === current?.mode && h.score !== null);
  const delta = spoke && previous?.score != null ? score - previous.score : null;

  // Score ring geometry
  const R = 70, C = 2 * Math.PI * R;
  const dash = shown && spoke ? (score / 100) * C : 0;

  const tiles = spoke && stats ? [
    { icon: Gauge, label: "Pace", value: stats.avgWpm ? `${stats.avgWpm}` : "—", unit: stats.avgWpm ? "wpm" : "", note: paceNote(stats.avgWpm) },
    { icon: MessageCircleWarning, label: "Fillers", value: `${stats.totalFillers}`, unit: "", note: fillerNote(stats.fillersPerTurn) },
    stats.scriptAccuracy !== null
      ? { icon: FileText, label: "Script match", value: `${stats.scriptAccuracy}`, unit: "%", note: accuracyNote(stats.scriptAccuracy) }
      : { icon: Timer, label: "Avg pause", value: (stats.avgSilenceMs / 1000).toFixed(1), unit: "s", note: pauseNote(stats.avgSilenceMs / 1000) },
  ] : [];

  return (
    <>
      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
      <div className="w-full max-w-2xl mx-auto px-5 sm:px-8 pt-6 sm:pt-8 pb-8 flex flex-col gap-6">

        {/* ── Hero: grade ring ───────────────────────────────────── */}
        <section className="flex flex-col items-center text-center gap-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <PersonaAvatar name={name} size={24} />
            <span>Session with <span className="text-foreground font-medium">{name}</span>{subject ? ` · ${subject}` : ""}</span>
          </div>

          <div className="relative w-[200px] h-[200px]">
            <div className="absolute inset-6 rounded-full blur-2xl opacity-40" style={{ background: `linear-gradient(145deg, ${colors.from}, ${colors.to})` }} aria-hidden />
            <svg viewBox="0 0 160 160" className="relative w-full h-full -rotate-90" aria-hidden>
              <defs>
                <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor={colors.from} /><stop offset="1" stopColor={colors.to} />
                </linearGradient>
              </defs>
              <circle cx="80" cy="80" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" />
              {spoke && <circle cx="80" cy="80" r={R} fill="none" stroke="url(#ring)" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={`${dash} ${C}`} style={{ transition: "stroke-dasharray 1.1s cubic-bezier(.2,.8,.2,1)" }} />}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-6xl font-black tracking-tight leading-none">{grade}</span>
              <span className="text-sm text-muted-foreground mt-1">{spoke ? `${score} / 100` : "no score"}</span>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold">{spoke ? GRADE_LINE[grade] : "No speech recorded"}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {spoke ? `${turnCount} turn${turnCount !== 1 ? "s" : ""} · ${formatDuration(durationMs)}` : "Tap the mic and speak to get a score next time."}
            </p>
          </div>

          {/* Chips: XP, streak, comparison */}
          {spoke && (
            <div className="flex flex-wrap justify-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full border border-xp/30 bg-xp/10 px-3 py-1 text-sm font-semibold text-xp">
                <Zap className="w-3.5 h-3.5" />+{xpEarned} XP
              </span>
              {streakDays > 0 && (
                <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm">
                  <Flame className="w-3.5 h-3.5 text-streak" />{streakDays}-day streak
                </span>
              )}
              {delta !== null && (
                <span className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm",
                  delta > 0 ? "border-success/30 bg-success/10" : delta < 0 ? "border-warn/30 bg-warn/10" : "border-white/10 bg-white/5")}>
                  {delta >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-success" /> : <TrendingDown className="w-3.5 h-3.5 text-warn" />}
                  {delta > 0 ? `+${delta}` : delta} vs last time
                </span>
              )}
            </div>
          )}
        </section>

        {/* ── Level ─────────────────────────────────────────────── */}
        <section className={cn("glass p-4 flex items-center gap-4", leveledUp && "ring-1 ring-xp/40")}>
          <span className="relative flex-shrink-0">
            <UserAvatar size={48} badge />
            {leveledUp && <Sparkles className="absolute -top-1 -left-1 w-4 h-4 text-xp" />}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-semibold">{leveledUp ? `Level up! You're now a ${now.name}` : `Level ${levelNum} · ${now.name}`}</p>
              <p className="text-xs text-muted-foreground font-mono whitespace-nowrap flex-shrink-0">{totalXp} XP</p>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-level to-xp transition-all duration-1000"
                style={{ width: `${shown ? now.progress : 0}%` }} />
            </div>
            {levelNum < LEVELS.length && (
              <p className="text-xs text-muted-foreground mt-1.5">{now.nextXp - totalXp} XP to {LEVELS[levelNum]}</p>
            )}
          </div>
        </section>

        {/* ── Stats ─────────────────────────────────────────────── */}
        {tiles.length > 0 && (
          <section className="grid grid-cols-3 gap-2 sm:gap-3">
            {tiles.map(t => {
              const Icon = t.icon;
              return (
                <div key={t.label} className="glass p-3 sm:p-4 min-w-0">
                  <p className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted-foreground truncate"><Icon className="w-3.5 h-3.5 flex-shrink-0" />{t.label}</p>
                  <p className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-bold tracking-tight">{t.value}<span className="text-xs sm:text-sm font-normal text-muted-foreground ml-1">{t.unit}</span></p>
                  <p className={cn("text-[11px] sm:text-xs mt-1 leading-snug", TONE[t.note.tone])}>{t.note.text}</p>
                </div>
              );
            })}
          </section>
        )}

        {/* ── Breakdown ─────────────────────────────────────────── */}
        {spoke && Object.keys(traitScores).length > 0 && (
          <section className="glass p-5 flex flex-col gap-4">
            <h2 className="text-sm font-semibold">Score breakdown</h2>
            {Object.entries(traitScores).map(([id, s]) => {
              const pct = Math.round(s as number);
              return (
                <div key={id}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span>{TRAIT_LABELS[id] ?? id.replace(/_/g, " ")}</span>
                    <span className="font-mono font-semibold">{pct}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-1000"
                      style={{ width: `${shown ? pct : 0}%`, background: `linear-gradient(90deg, ${colors.from}, ${colors.to})` }} />
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* ── Moments ───────────────────────────────────────────── */}
        {moments.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Key moments</h2>
            {moments.map((m, i) => {
              const best = m.type === "best";
              return (
                <div key={i} className={cn("glass p-4 flex gap-3 border-l-2", best ? "border-l-success" : "border-l-warn")}>
                  <div className={cn("w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0", best ? "bg-success/15" : "bg-warn/15")}>
                    {best ? <Sparkles className="w-4 h-4 text-success" /> : <Target className="w-4 h-4 text-warn" />}
                  </div>
                  <div className="min-w-0">
                    <p className={cn("text-[11px] uppercase tracking-widest", best ? "text-success" : "text-warn")}>{best ? "Highlight" : "To work on"}</p>
                    <p className="font-medium">{m.reason}</p>
                    {m.snippet && <p className="text-sm text-muted-foreground italic mt-1 line-clamp-2">“{m.snippet}”</p>}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {retryError && <p className="text-destructive text-sm glass p-3" role="alert">{retryError}</p>}
      </div>

      </div>

      {/* ── Footer actions: part of the dialog, never floating over content ── */}
      <footer className="flex-shrink-0 border-t border-white/10 bg-background/80 backdrop-blur-xl px-3 sm:px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => leave("home")} aria-label="Home"
            className="flex items-center gap-2 rounded-full px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-white/5">
            <Home className="w-4 h-4" /><span className="hidden sm:inline">Home</span>
          </button>
          <button onClick={() => leave("dashboard")} aria-label="Progress"
            className="flex items-center gap-2 rounded-full px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-white/5">
            <BarChart3 className="w-4 h-4" /><span className="hidden sm:inline">Progress</span>
          </button>
          <button onClick={tryAgain} disabled={retrying}
            className="ml-auto flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: `linear-gradient(135deg, ${colors.from}, ${colors.to})` }}>
            {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
            Talk to {name} again
          </button>
        </div>
      </footer>
    </>
  );
}
