"use client";
import { useEffect, useState } from "react";
import { Settings, Zap, Flame, ChevronRight, Plus, AlertCircle, BarChart3, FileText } from "lucide-react";
import { useStore } from "@/store";
import { cn, xpToLevel } from "@/lib/utils";
import type { Scenario } from "@/lib/scenarios";
import { beginSession } from "@/lib/session-client";

const MODE_ICONS = { improv: "🎲", script: "📄", alter_ego: "🎭" };
const MODE_LABELS = { improv: "Improv", script: "Script", alter_ego: "Alter Ego" };
const COMING_SOON = new Set<string>([]);
const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "social", label: "Social" },
  { id: "work", label: "Work" },
  { id: "dating", label: "Dating" },
  { id: "speaking", label: "Speaking" },
] as const;
const DIFF_COLORS = { easy: "text-success", medium: "text-warn", hard: "text-destructive" };

export function HomeScreen() {
  const { setScreen, selectedScenario, setSelectedScenario, selectedMode, setSelectedMode,
          selectedAlterEgo, activeScript, totalXp, streakDays, apiKey } = useStore();

  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading]     = useState(true);
  const [starting, setStarting]   = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [category, setCategory]   = useState<(typeof CATEGORIES)[number]["id"]>("all");
  const visible = category === "all" ? scenarios : scenarios.filter(s => s.tags.includes(category));

  const level = xpToLevel(totalXp);
  const noKey = !apiKey;

  useEffect(() => {
    fetch("/api/scenarios")
      .then(r => r.json())
      .then(d => setScenarios(d.scenarios ?? []))
      .catch(() => setError("Could not load scenarios"))
      .finally(() => setLoading(false));
  }, []);

  const handleStart = async () => {
    if (!selectedScenario || noKey) return;
    setStarting(true); setError(null);
    try { await beginSession(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setStarting(false); }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">VoiceUp</h1>
          <p className="text-muted-foreground text-sm">Your voice. Your rules.</p>
        </div>
        <div className="flex items-center gap-3">
          {streakDays > 0 && <span className="text-streak text-sm font-medium flex items-center gap-1"><Flame className="w-4 h-4" />{streakDays}</span>}
          <span className="level-badge flex items-center gap-1"><Zap className="w-3 h-3" />{level.name}</span>
          <button onClick={() => setScreen("dashboard")} title="Progress" aria-label="Progress dashboard"
            className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
            <BarChart3 className="w-5 h-5" />
          </button>
          <button onClick={() => setScreen("settings")} title="Settings" aria-label="Settings" className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* No key warning */}
      {noKey && (
        <button onClick={() => setScreen("settings")} className="glass p-4 flex items-center gap-3 text-warn hover:bg-warn/5 transition-colors text-left">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium">Add your API key to start</p>
            <p className="text-xs text-muted-foreground">Groq is free — takes 30 seconds to set up</p>
          </div>
          <ChevronRight className="w-4 h-4 ml-auto" />
        </button>
      )}

      {/* XP bar */}
      <div className="glass p-3">
        <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
          <span>{level.name}</span>
          <span className="text-xp font-mono font-bold">{totalXp} XP</span>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-primary to-xp rounded-full transition-all duration-700" style={{ width: `${level.progress}%` }} />
        </div>
      </div>

      {/* Mode selector */}
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Mode</p>
        <div className="grid grid-cols-3 gap-2">
          {(["improv", "script", "alter_ego"] as const).map(mode => {
            const soon = COMING_SOON.has(mode);
            return (
              <button key={mode} onClick={() => !soon && setSelectedMode(mode)} disabled={soon}
                title={soon ? "Script mode (practise from your own script) is coming soon" : undefined}
                className={cn("relative p-3 rounded-lg border text-sm font-medium transition-all text-left",
                  soon ? "border-border bg-card text-muted-foreground/50 cursor-not-allowed"
                  : selectedMode === mode ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40")}>
                {soon && <span className="absolute top-2 right-2 text-[10px] uppercase tracking-wider rounded-full px-1.5 py-0.5 bg-muted text-muted-foreground">Soon</span>}
                <span className={cn("text-lg block mb-1", soon && "opacity-50")}>{MODE_ICONS[mode]}</span>
                {MODE_LABELS[mode]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Alter ego picker */}
      {selectedMode === "alter_ego" && (
        <div className="glass p-4 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">Alter Ego</p>
            {selectedAlterEgo ? <p className="font-semibold">{selectedAlterEgo.name}</p> : <p className="text-muted-foreground text-sm">None selected</p>}
          </div>
          <button onClick={() => setScreen("alter-ego")} className="text-sm text-primary flex items-center gap-1 hover:underline">
            <Plus className="w-3.5 h-3.5" />{selectedAlterEgo ? "Change" : "Create"}
          </button>
        </div>
      )}

      {/* Script picker */}
      {selectedMode === "script" && (
        <div className="glass p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-0.5">Script</p>
            {activeScript ? (
              <>
                <p className="font-semibold truncate">{activeScript.title}</p>
                <p className="text-xs text-muted-foreground">
                  You play {activeScript.userCharacter} · {activeScript.lines.filter(l => l.character === activeScript.userCharacter).length} lines
                </p>
              </>
            ) : <p className="text-muted-foreground text-sm">Upload a PDF or paste a script</p>}
          </div>
          <button onClick={() => setScreen("script")} className="text-sm text-primary flex items-center gap-1 hover:underline flex-shrink-0">
            <FileText className="w-3.5 h-3.5" />{activeScript ? "Change" : "Add script"}
          </button>
        </div>
      )}

      {/* Scenarios */}
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
          {selectedMode === "script" ? "Choose your scene partner's voice" : "Choose a scenario"}
        </p>
        <div className="flex gap-1.5 mb-3 overflow-x-auto">
          {CATEGORIES.map(c => (
            <button key={c.id} onClick={() => setCategory(c.id)}
              className={cn("px-3 py-1 rounded-full text-xs border transition-colors whitespace-nowrap",
                category === c.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40")}>
              {c.label}
            </button>
          ))}
        </div>
        {loading && <p className="text-muted-foreground text-sm text-center py-6">Loading…</p>}
        {error && <p className="text-destructive text-sm glass p-3">{error}</p>}
        <div className="flex flex-col gap-2">
          {visible.map(s => (
            <button key={s.id} onClick={() => setSelectedScenario(s)}
              className={cn("text-left p-4 rounded-xl border transition-all",
                selectedScenario?.id === s.id ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40")}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{s.title}</p>
                  <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{s.description}</p>
                </div>
                <ChevronRight className={cn("w-4 h-4 mt-0.5 flex-shrink-0", selectedScenario?.id === s.id ? "text-primary" : "text-muted-foreground/40")} />
              </div>
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <span>with {s.personaName}</span>
                <span>·</span>
                <span>{s.accent}</span>
                <span>·</span>
                <span className={cn("font-medium capitalize", DIFF_COLORS[s.difficulty])}>{s.difficulty}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Start */}
      <button onClick={handleStart}
        disabled={!selectedScenario || starting || noKey
          || (selectedMode === "alter_ego" && !selectedAlterEgo)
          || (selectedMode === "script" && !activeScript)}
        className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all mt-2">
        {starting ? "Starting…" : noKey ? "Add API key to start →" : "Start Session →"}
      </button>
    </div>
  );
}
