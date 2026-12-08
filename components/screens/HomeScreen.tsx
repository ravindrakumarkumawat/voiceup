"use client";
import { useEffect, useState } from "react";
import { Settings, Flame, BarChart3, FileText, Plus, Mic, Play, Square, KeyRound, Shuffle, Drama, ChevronRight } from "lucide-react";
import { useStore } from "@/store";
import { cn, xpToLevel } from "@/lib/utils";
import type { Scenario } from "@/lib/scenarios";
import { beginSession } from "@/lib/session-client";
import { personaStyle } from "@/lib/persona-style";
import { previewVoice } from "@/lib/voice";
import { Orb } from "@/components/ui/Orb";
import { PersonaAvatar } from "@/components/ui/PersonaAvatar";
import { UserAvatar } from "@/components/ui/UserAvatar";

type Mode = "improv" | "script" | "alter_ego";

const MODES: Array<{ id: Mode; label: string; icon: typeof Shuffle; blurb: string }> = [
  { id: "improv",    label: "Improv",    icon: Shuffle,  blurb: "Unscripted conversation react in the moment, like real life." },
  { id: "alter_ego", label: "Alter Ego", icon: Drama,    blurb: "Build the communicator you want to be; the persona coaches you toward it." },
  { id: "script",    label: "Script",    icon: FileText, blurb: "Rehearse your lines from a script, the AI reads everyone else's part." },
];

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "social", label: "Social" },
  { id: "work", label: "Work" },
  { id: "dating", label: "Dating" },
  { id: "speaking", label: "Speaking" },
] as const;

const STEPS = [
  { n: 1, title: "Pick who to talk to", body: "Ten personas, from a party stranger to a tough negotiator." },
  { n: 2, title: "Tap the mic and speak", body: "They answer out loud, in their own voice and push back." },
  { n: 3, title: "Get scored", body: "Pace, filler words and pauses, tracked across sessions." },
];

const DIFFICULTY_DOTS = { easy: 1, medium: 2, hard: 3 } as const;

export function HomeScreen() {
  const { setScreen, selectedScenario, setSelectedScenario, selectedMode, setSelectedMode,
          selectedAlterEgo, activeScript, totalXp, streakDays, apiKey, history } = useStore();

  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading]     = useState(true);
  const [starting, setStarting]   = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [category, setCategory]   = useState<(typeof CATEGORIES)[number]["id"]>("all");
  const [previewing, setPreviewing] = useState<string | null>(null);

  const level = xpToLevel(totalXp);
  const visible = category === "all" ? scenarios : scenarios.filter(s => s.tags.includes(category));
  const persona = selectedScenario;
  const colors = personaStyle(persona?.personaName);

  useEffect(() => {
    fetch("/api/scenarios")
      .then(r => r.json())
      .then(d => {
        const list: Scenario[] = d.scenarios ?? [];
        setScenarios(list);
        // Always have someone selected so "Start talking" works from the first second
        const current = useStore.getState().selectedScenario;
        const fresh = current && list.find(s => s.id === current.id);
        setSelectedScenario(fresh ?? list[0] ?? null);
      })
      .catch(() => setError("Could not load scenarios"))
      .finally(() => setLoading(false));
  }, [setSelectedScenario]);

  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);

  // What the main button does right now — it always leads somewhere useful
  const cta: { label: string; icon: typeof Mic; action: () => void; primary: boolean } =
    !apiKey ? { label: "Add a free API key to start", icon: KeyRound, action: () => setScreen("settings"), primary: true }
    : selectedMode === "alter_ego" && !selectedAlterEgo ? { label: "Create your alter ego", icon: Plus, action: () => setScreen("alter-ego"), primary: true }
    : selectedMode === "script" && !activeScript ? { label: "Add a script", icon: FileText, action: () => setScreen("script"), primary: true }
    : { label: persona ? `Start talking to ${persona.personaName}` : "Start talking", icon: Mic, action: () => handleStart(), primary: true };

  async function handleStart() {
    if (!persona || starting) return;
    window.speechSynthesis?.cancel();
    setStarting(true); setError(null);
    try { await beginSession(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setStarting(false); }
  }

  const togglePreview = (s: Scenario) => {
    if (previewing === s.id) { window.speechSynthesis?.cancel(); setPreviewing(null); return; }
    setPreviewing(s.id);
    previewVoice(s.activationPhrase, s.voice, () => setPreviewing(p => (p === s.id ? null : p)));
  };

  const CtaIcon = cta.icon;
  const modeInfo = MODES.find(m => m.id === selectedMode)!;

  return (
    <div className="relative min-h-screen hero-glow">
      {/* ── Top bar (sticky) ──────────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-white/5 bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/50">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full" style={{ background: "radial-gradient(circle at 30% 25%, rgba(255,255,255,.5), transparent 45%), linear-gradient(145deg,#8b5cf6,#ec4899)" }} aria-hidden />
            <span className="text-lg font-bold tracking-tight">VoiceUp</span>
          </div>
          <nav className="flex items-center gap-1.5">
            {streakDays > 0 && (
              <span className="hidden sm:flex items-center gap-1 text-sm font-medium text-streak px-2" title={`${streakDays}-day streak`}>
                <Flame className="w-4 h-4" />{streakDays}
              </span>
            )}
            <button onClick={() => setScreen("dashboard")} title="Your progress"
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 pl-1 pr-3 py-1 text-xs hover:bg-white/10 transition-colors">
              <UserAvatar size={26} />
              <span className="font-semibold">{level.name}</span>
              <span className="hidden sm:block w-14 h-1 rounded-full bg-muted overflow-hidden">
                <span className="block h-full bg-level rounded-full" style={{ width: `${level.progress}%` }} />
              </span>
            </button>
            <button onClick={() => setScreen("dashboard")} aria-label="Progress dashboard" title="Progress"
              className="p-2 rounded-full hover:bg-white/5 text-muted-foreground hover:text-foreground"><BarChart3 className="w-5 h-5" /></button>
            <button onClick={() => setScreen("settings")} aria-label="Settings" title="Settings"
              className="p-2 rounded-full hover:bg-white/5 text-muted-foreground hover:text-foreground"><Settings className="w-5 h-5" /></button>
          </nav>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-8 pb-36 flex flex-col gap-10">

        {/* ── Hero: the main feature, front and centre ─────────────── */}
        <section className="flex flex-col-reverse md:flex-row items-center gap-8 md:gap-6">
          <div className="flex-1 text-center md:text-left flex flex-col items-center md:items-start gap-4">
            <span className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold">Voice-first practice</span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.05]">
              Practice real conversations, <span className="bg-gradient-to-r from-primary to-pink-500 bg-clip-text text-transparent">out loud.</span>
            </h1>
            <p className="text-muted-foreground max-w-md">
              Talk to an AI persona with your voice. They reply in their own voice, push back like a real person,
              and score you when you&apos;re done.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-3 mt-1">
              <button onClick={cta.action} disabled={starting || loading}
                className="group flex items-center gap-2.5 rounded-full pl-4 pr-6 py-3.5 font-semibold text-white shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${colors.from}, ${colors.to})`, boxShadow: `0 10px 30px -10px ${colors.from}` }}>
                <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center"><CtaIcon className="w-4 h-4" /></span>
                {starting ? "Starting…" : cta.label}
              </button>
              {persona && (
                <button onClick={() => togglePreview(persona)}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm hover:bg-white/10 transition-colors">
                  {previewing === persona.id ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  Hear {persona.personaName}
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Tap to talk · Free with a Groq key · Nothing to install</p>
            {error && <p className="text-destructive text-sm glass px-3 py-2">{error}</p>}
          </div>

          <button onClick={cta.action} aria-label={cta.label} className="flex-shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Orb state={previewing === persona?.id ? "speaking" : starting ? "thinking" : "idle"} from={colors.from} to={colors.to} size={240}>
              {persona && (
                <div className="flex flex-col items-center text-white drop-shadow">
                  <PersonaAvatar name={persona.personaName} size={92} className="ring-2 ring-white/40 shadow-xl" />
                  <span className="text-2xl font-bold mt-1.5 leading-tight">{persona.personaName}</span>
                  <span className="text-xs opacity-80">{persona.title}</span>
                </div>
              )}
            </Orb>
          </button>
        </section>

        {/* ── How it works (new users) ─────────────────────────────── */}
        {history.length < 3 && (
          <section aria-label="How it works" className="grid sm:grid-cols-3 gap-3">
            {STEPS.map(s => (
              <div key={s.n} className="glass p-4 flex gap-3">
                <span className="w-7 h-7 rounded-full bg-primary/15 text-primary text-sm font-bold flex items-center justify-center flex-shrink-0">{s.n}</span>
                <div>
                  <p className="text-sm font-semibold">{s.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{s.body}</p>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* ── Practice style ───────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold">Practice style</h2>
          <div className="flex p-1 rounded-full bg-white/5 border border-white/10 w-full sm:w-fit" role="tablist" aria-label="Practice style">
            {MODES.map(m => {
              const Icon = m.icon;
              return (
                <button key={m.id} role="tab" aria-selected={selectedMode === m.id} onClick={() => setSelectedMode(m.id)}
                  className={cn("flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all",
                    selectedMode === m.id ? "tab-active text-white" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}>
                  <Icon className="w-4 h-4" />{m.label}
                </button>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">{modeInfo.blurb}</p>

          {selectedMode === "alter_ego" && (
            <ContextCard icon={Drama} label="Your alter ego"
              value={selectedAlterEgo ? selectedAlterEgo.name : null}
              detail={selectedAlterEgo ? selectedAlterEgo.traits.map(t => t.label).join(" · ") : "Answer 4 quick questions to build one"}
              action={selectedAlterEgo ? "Change" : "Create"} onAction={() => setScreen("alter-ego")} />
          )}
          {selectedMode === "script" && (
            <ContextCard icon={FileText} label="Your script"
              value={activeScript ? activeScript.title : null}
              detail={activeScript
                ? `You play ${activeScript.userCharacter} · ${activeScript.lines.filter(l => l.character === activeScript.userCharacter).length} lines`
                : "Upload a PDF or paste a script"}
              action={activeScript ? "Change" : "Add script"} onAction={() => setScreen("script")} />
          )}
        </section>

        {/* ── Personas ─────────────────────────────────────────────── */}
        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <h2 className="text-sm font-semibold">
              {selectedMode === "script" ? "Who reads the other parts?" : "Who do you want to talk to?"}
            </h2>
            <div className="flex gap-1.5 overflow-x-auto">
              {CATEGORIES.map(c => (
                <button key={c.id} onClick={() => setCategory(c.id)}
                  className={cn("px-3 py-1 rounded-full text-xs border transition-colors whitespace-nowrap",
                    category === c.id ? "chip-active text-white" : "border-white/10 text-muted-foreground hover:text-foreground hover:border-white/20")}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {loading && <p className="text-muted-foreground text-sm text-center py-8">Loading personas…</p>}

          <div className="grid sm:grid-cols-2 gap-3">
            {visible.map(s => {
              const selected = persona?.id === s.id;
              const c = personaStyle(s.personaName);
              return (
                <div key={s.id} role="button" tabIndex={0} aria-pressed={selected}
                  onClick={() => setSelectedScenario(s)}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedScenario(s); } }}
                  className={cn("relative text-left p-4 rounded-2xl border bg-white/[0.03] transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected ? "border-transparent" : "border-white/10 hover:border-white/20 hover:bg-white/[0.05]")}
                  style={selected ? { boxShadow: `0 0 0 2px ${c.from}, 0 12px 30px -16px ${c.from}`, background: `linear-gradient(135deg, ${c.from}14, ${c.to}0d)` } : undefined}>
                  <div className="flex items-start gap-3">
                    <PersonaAvatar name={s.personaName} size={56} speaking={previewing === s.id} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{s.personaName}</p>
                        <button onClick={e => { e.stopPropagation(); togglePreview(s); }}
                          aria-label={previewing === s.id ? `Stop ${s.personaName}` : `Hear ${s.personaName}'s voice`}
                          title="Hear their voice"
                          className="w-7 h-7 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/15 text-muted-foreground hover:text-foreground transition-colors">
                          {previewing === s.id ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
                        </button>
                      </div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider bg-clip-text text-transparent -mt-0.5"
                        style={{ backgroundImage: `linear-gradient(90deg, ${c.from}, ${c.to})`, filter: "brightness(1.35)" }}>{s.vibe}</p>
                      <p className="text-sm text-foreground/90 mt-1">{s.title}</p>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
                      <div className="flex items-center gap-2 mt-2.5 text-[11px] text-muted-foreground">
                        <span className="rounded-full border border-white/10 px-2 py-0.5">{s.accent}</span>
                        <span className="flex items-center gap-1" title={`Difficulty: ${s.difficulty}`}>
                          {[1, 2, 3].map(i => (
                            <span key={i} className={cn("w-1.5 h-1.5 rounded-full", i <= DIFFICULTY_DOTS[s.difficulty] ? "bg-foreground/70" : "bg-white/15")} />
                          ))}
                          <span className="capitalize ml-0.5">{s.difficulty}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* ── Start bar (sticky) ───────────────────────────────────── */}
      <div className="fixed inset-x-0 bottom-0 z-20 px-4 pb-4 pt-8 pointer-events-none bg-gradient-to-t from-background via-background/90 to-transparent">
        <div className="max-w-3xl mx-auto glass !rounded-full p-2 pl-3 flex items-center gap-3 pointer-events-auto">
          {persona && <PersonaAvatar name={persona.personaName} size={36} />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{persona ? `${persona.personaName} · ${persona.title}` : "Pick someone to talk to"}</p>
            <p className="text-xs text-muted-foreground truncate">{modeInfo.label}</p>
          </div>
          <button onClick={cta.action} disabled={starting || loading}
            className="flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap"
            style={{ background: `linear-gradient(135deg, ${colors.from}, ${colors.to})` }}>
            <CtaIcon className="w-4 h-4" />
            <span className="hidden sm:inline">{starting ? "Starting…" : cta.label}</span>
            <span className="sm:hidden">{starting ? "…" : "Start"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ContextCard({ icon: Icon, label, value, detail, action, onAction }: {
  icon: typeof FileText; label: string; value: string | null; detail: string; action: string; onAction: () => void;
}) {
  const empty = value === null;
  return (
    <button onClick={onAction}
      className={cn("group w-full rounded-2xl p-4 flex items-center gap-4 text-left transition-colors border",
        empty ? "border-dashed border-white/15 bg-white/[0.02] hover:border-primary/50 hover:bg-white/[0.04]"
              : "border-white/10 bg-white/5 hover:bg-white/[0.07]")}>
      <span className={cn("w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0",
        empty ? "bg-primary/15 text-primary" : "bg-gradient-to-br from-primary to-pink-500 text-white shadow-lg")}>
        <Icon className="w-5 h-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className="font-semibold truncate">{value ?? (empty ? `No ${label.replace(/^Your /i, "").toLowerCase()} yet` : "")}</p>
        <p className="text-xs text-muted-foreground truncate">{detail}</p>
      </div>
      <span className={cn("flex items-center gap-1 flex-shrink-0 rounded-full text-sm font-semibold transition-all",
        empty ? "tab-active text-white h-9 px-4 group-hover:brightness-110"
              : "h-9 pl-4 pr-3 border border-white/10 bg-white/5 text-foreground group-hover:bg-white/10")}>
        {empty ? <><Plus className="w-4 h-4 -ml-1" />{action}</> : <>{action}<ChevronRight className="w-4 h-4" /></>}
      </span>
    </button>
  );
}
