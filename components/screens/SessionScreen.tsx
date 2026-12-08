"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { X, Eye, EyeOff, MessageSquare, Timer, AlertTriangle } from "lucide-react";
import { useStore } from "@/store";
import { useVoicePipeline } from "@/hooks/useVoicePipeline";
import { cn, formatDuration } from "@/lib/utils";
import { nanoid } from "@/lib/utils";
import { personaStyle } from "@/lib/persona-style";
import { Orb, type OrbState } from "@/components/ui/Orb";
import { PersonaAvatar } from "@/components/ui/PersonaAvatar";
import { DebriefView } from "@/components/screens/DebriefScreen";
import { TalkControl } from "@/components/ui/TalkControl";
import { UserAvatar } from "@/components/ui/UserAvatar";

export function SessionScreen() {
  const { sessionId, activationPhrase, scriptCue, selectedMode,
          selectedScenario, selectedAlterEgo, addXp, recordPractice, addHistory, setDebrief } = useStore();
  const isScript = selectedMode === "script";

  const [elapsedMs, setElapsedMs] = useState(0);
  const [ending, setEnding]       = useState(false);   // scoring in progress
  const [showResults, setShowResults] = useState(false); // results panel slid up over the conversation
  const [error, setError]         = useState<string | null>(null);
  const [cue, setCue]             = useState<string | null>(scriptCue);   // script: user's next line
  const [scriptDone, setScriptDone] = useState(false);
  const [hideLines, setHideLines] = useState(false);                     // script: memorisation mode
  const [showTranscript, setShowTranscript] = useState(true);
  const startRef  = useRef(0);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { isListening, isProcessing, isAISpeaking, silenceMs, turns, fillerTotal, turnNumber,
          startListening, stopListening, stopSpeaking, levelRef } = useVoicePipeline({
    sessionId: sessionId ?? "",
    voice: selectedScenario?.voice,
    personaName: selectedScenario?.personaName,
    onScriptUpdate: ({ cue, complete }) => { setCue(cue); setScriptDone(complete); },
    openingLine: activationPhrase,
    active: true,   // no countdown — the persona greets you as soon as the conversation opens
    onError: (msg: string) => setError(friendlyError(msg)),
  });

  // Elapsed timer
  useEffect(() => {
    startRef.current = Date.now();
    timerRef.current = setInterval(() => setElapsedMs(Date.now() - startRef.current), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  // Warn before closing the tab mid-conversation (not once results are showing)
  useEffect(() => {
    if (showResults) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [showResults]);

  const name = selectedScenario?.personaName ?? "AI";
  const colors = personaStyle(selectedScenario?.personaName);
  const micDisabled = isProcessing || ending || scriptDone;

  // Tap to toggle OR hold to talk — one control for both.
  // A short press (< TAP_MS) latches the mic on until the next tap; a longer press sends on release.
  // Pressing while the persona speaks interrupts them, like a real conversation.
  const TAP_MS = 350;
  const downAtRef  = useRef(0);
  const latchedRef = useRef(false);   // mic is on in tap mode
  const stopperRef = useRef(false);   // this press is the tap that ends a latched turn
  const [latched, setLatched] = useState(false);
  const setLatch = useCallback((on: boolean) => { latchedRef.current = on; setLatched(on); }, []);

  const pressDown = useCallback(() => {
    if (latchedRef.current) { stopperRef.current = true; setLatch(false); stopListening(); return; }
    stopperRef.current = false;
    if (micDisabled) { downAtRef.current = 0; return; }
    setError(null);
    if (isAISpeaking) stopSpeaking();
    downAtRef.current = Date.now();
    startListening();
  }, [micDisabled, isAISpeaking, stopSpeaking, startListening, stopListening, setLatch]);

  const pressUp = useCallback(() => {
    if (stopperRef.current) { stopperRef.current = false; return; }
    if (!downAtRef.current) return;                       // press was ignored (mic disabled)
    const held = Date.now() - downAtRef.current;
    downAtRef.current = 0;
    if (held < TAP_MS) setLatch(true);                    // quick tap → keep listening
    else stopListening();                                 // hold → send on release
  }, [stopListening, setLatch]);

  const cancelPress = useCallback(() => {
    stopperRef.current = false; downAtRef.current = 0;
    setLatch(false); stopListening();
  }, [stopListening, setLatch]);

  // Recording ended some other way (error, End button) → drop the latch
  useEffect(() => { if (!isListening && latchedRef.current && !downAtRef.current) setLatch(false); }, [isListening, setLatch]);

  // Space: tap to toggle, or hold
  useEffect(() => {
    if (ending || showResults) return;
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest("input, textarea, [contenteditable]");
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e)) return;
      e.preventDefault();
      if (!e.repeat) pressDown();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space" || typing(e)) return;
      e.preventDefault();
      pressUp();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [ending, showResults, pressDown, pressUp]);

  const connecting = !!activationPhrase && turns.length === 0 && !isAISpeaking;
  const orbState: OrbState = isListening ? "listening"
    : isProcessing || ending || connecting ? "thinking"
    : isAISpeaking ? "speaking" : "idle";
  const lastAi = [...turns].reverse().find(t => t.role === "ai");
  const status = ending ? "Scoring your conversation…"
    : connecting ? `Connecting to ${name}…`
    : isListening ? (latched ? "Listening — tap to send" : "Listening — release to send")
    : isProcessing ? `${name} is thinking…`
    : isAISpeaking ? `${name} is speaking — tap to interrupt`
    : scriptDone ? "Script complete"
    : "Tap or hold to talk";

  // Auto-scroll
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [turns.length]);

  const handleEnd = useCallback(async () => {
    if (!sessionId || ending) return;
    setEnding(true);
    stopSpeaking();
    if (timerRef.current) clearInterval(timerRef.current);

    try {
      const { selectedMode } = useStore.getState();
      const traitIds = selectedMode === "alter_ego" ? (selectedAlterEgo?.traits.map(t => t.id) ?? []) : [];
      const res = await fetch("/api/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, trait_ids: traitIds }),
      });
      const result = await res.json();
      // Only sessions where the user actually spoke earn XP and count toward the streak
      if (turnNumber > 0) {
        addXp(result.xpEarned ?? 50);
        recordPractice();
      } else {
        result.xpEarned = 0;
      }
      setDebrief({ ...result, turnCount: turnNumber, durationMs: elapsedMs });
      if (turnNumber > 0 && result.stats && selectedScenario) {
        addHistory({
          id: nanoid(),
          endedAt: Date.now(),
          scenarioId: selectedScenario.id,
          scenarioTitle: selectedMode === "script"
            ? (useStore.getState().activeScript?.title ?? "Script") : selectedScenario.title,
          mode: selectedMode,
          score: result.alignmentScore ?? null,
          xpEarned: result.xpEarned ?? 0,
          durationMs: elapsedMs,
          stats: result.stats,
        });
      }
    } catch (e) {
      console.error("Failed to end session:", e);
    }

    // Results slide up over this conversation — no separate screen
    setEnding(false);
    setShowResults(true);
  }, [sessionId, ending, turnNumber, elapsedMs, selectedAlterEgo, selectedMode, selectedScenario, stopSpeaking,
      addXp, recordPractice, addHistory, setDebrief]);

  // Live session
  return (
    <div className="h-[100dvh] flex flex-col hero-glow">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <PersonaAvatar name={name} size={36} speaking={isAISpeaking} />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight">{name}</p>
            <p className="text-xs text-muted-foreground truncate">{isScript ? "Script" : selectedScenario?.title}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2.5 py-1 text-muted-foreground">
            <Timer className="w-3 h-3" />{formatDuration(elapsedMs)}
          </span>
          {fillerTotal > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-warn/10 border border-warn/20 px-2.5 py-1 text-warn" title="Filler words so far">
              <AlertTriangle className="w-3 h-3" />{fillerTotal}
            </span>
          )}
          {!isAISpeaking && !isListening && silenceMs > 1000 && (
            <span className={cn("hidden sm:flex rounded-full border px-2.5 py-1",
              silenceMs > 3000 ? "bg-success/10 border-success/20 text-success" : "bg-white/5 border-white/10 text-muted-foreground")}
              title="Pause before you speak">
              pause {(silenceMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>

        <button onClick={handleEnd} disabled={ending}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-white/5 border border-white/10 transition-colors">
          <X className="w-4 h-4" /><span className="hidden sm:inline">{ending ? "Scoring…" : "End"}</span>
        </button>
      </header>

      {/* Stage: orb + live caption */}
      <section className="flex-shrink-0 flex flex-col items-center px-4 pt-2 pb-4 gap-3">
        <Orb state={orbState} from={colors.from} to={colors.to} size={200} levelRef={levelRef}>
          <PersonaAvatar name={name} size={96} className="ring-2 ring-white/40 shadow-xl" />
        </Orb>
        <p className={cn("text-sm", isProcessing || ending || connecting ? "text-shimmer font-medium" : "text-muted-foreground")} aria-live="polite">{status}</p>
        {lastAi && (
          <p className="text-center text-lg sm:text-xl font-medium max-w-xl leading-snug">“{lastAi.text}”</p>
        )}
      </section>

      {/* Transcript */}
      <section className="flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto px-4">
        <button onClick={() => setShowTranscript(v => !v)}
          className="self-center flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground py-1">
          <MessageSquare className="w-3.5 h-3.5" />{showTranscript ? "Hide" : "Show"} transcript ({turns.length})
        </button>
        {showTranscript && (
          <div className="flex-1 overflow-y-auto py-2 flex flex-col gap-2.5">
            {turns.length === 0 && (
              <p className="text-center text-muted-foreground text-sm py-6">
                {isScript ? "You start — say your first line." : "Your conversation will appear here."}
              </p>
            )}
            {turns.map((t, i) => (
              <div key={i} className={cn("flex gap-2 max-w-[85%]", t.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto")}>
                {t.role === "ai"
                  ? <PersonaAvatar name={name} size={26} className="mt-1" />
                  : <UserAvatar size={28} className="mt-1" />}
                <div className={cn("px-3.5 py-2 rounded-2xl text-sm leading-relaxed",
                  t.role === "user" ? "bg-primary/15 rounded-tr-md" : "bg-white/5 rounded-tl-md")}>
                  <p>{t.text}</p>
                  {t.role === "user" && typeof t.accuracy === "number" && (
                    <p className={cn("text-xs mt-1 font-mono",
                      t.accuracy >= 85 ? "text-success" : t.accuracy >= 60 ? "text-warn" : "text-destructive")}>
                      {t.accuracy}% match{t.accuracy < 85 && t.expected ? <span className="font-sans text-muted-foreground"> · line: “{t.expected}”</span> : null}
                    </p>
                  )}
                  {t.role === "user" && t.fillerCount! > 0 && (
                    <p className="text-warn text-xs mt-1">{t.fillerCount} filler{t.fillerCount !== 1 ? "s" : ""}</p>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      {/* Controls */}
      <footer className="flex-shrink-0 max-w-2xl w-full mx-auto px-4 pb-6 pt-3 flex flex-col gap-3">
        {isScript && (scriptDone || cue) && (
          <div className="glass p-3">
            {scriptDone ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-success">Script complete — nice work.</p>
                <button onClick={handleEnd} disabled={ending}
                  className="text-sm px-3 py-1.5 rounded-full bg-primary text-primary-foreground font-medium">See results</button>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Your line</p>
                  <p className={cn("text-sm leading-relaxed transition-all", hideLines && "blur-sm select-none hover:blur-none")}>{cue}</p>
                </div>
                <button onClick={() => setHideLines(h => !h)} title={hideLines ? "Show lines" : "Hide lines (memorise)"}
                  aria-label={hideLines ? "Show lines" : "Hide lines"} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/5">
                  {hideLines ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-xs text-destructive glass p-3" role="alert">{error}</p>}

        <TalkControl
          state={isListening ? "listening" : isProcessing || ending || connecting ? "thinking" : isAISpeaking ? "speaking" : "idle"}
          latched={latched} disabled={micDisabled} levelRef={levelRef}
          from={colors.from} to={colors.to} personaName={name} error={error}
          onPointerDown={pressDown} onPointerUp={pressUp} onCancel={cancelPress} />
      </footer>

      {/* Results — slide up over the conversation */}
      {showResults && (
        <div className="fixed inset-0 z-40 flex flex-col sm:items-center sm:justify-center sm:p-6" role="dialog" aria-modal="true" aria-label="Session results">
          <div className="absolute inset-0 bg-background/75 backdrop-blur-md fade-in" />
          <div className={cn(
              "relative flex flex-col overflow-hidden shadow-2xl border border-white/10 results-in",
              // mobile: bottom sheet (closed at the bottom by its footer)
              "mt-auto w-full h-[92dvh] rounded-t-3xl border-b-0",
              // desktop: centred dialog with all corners and breathing room
              "sm:mt-0 sm:h-auto sm:max-h-[min(880px,calc(100dvh-48px))] sm:max-w-2xl sm:rounded-3xl sm:border-b")}
            style={{ background: `radial-gradient(70% 35% at 50% 0%, ${colors.from}24 0%, transparent 70%), hsl(var(--background))` }}>
            <div className="sm:hidden flex justify-center pt-3" aria-hidden>
              <span className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <DebriefView />
          </div>
        </div>
      )}
    </div>
  );
}

/** Turn raw provider errors ("401 {"error":{...}}") into a sentence people can act on */
function friendlyError(msg: string): string {
  const status = Number(msg.match(/^(\d{3})\b/)?.[1]);
  let detail = msg;
  try {
    const j = JSON.parse(msg.slice(msg.indexOf("{")));
    detail = j?.error?.message ?? j?.error ?? j?.message ?? msg;
  } catch { /* not JSON */ }
  if (status === 401 || /invalid api key/i.test(detail)) return "Your API key was rejected — check it in Settings.";
  if (status === 429) return "Rate limit reached — wait a few seconds and try again.";
  if (status >= 500) return `The AI provider had a problem (${status}). Try again in a moment.`;
  return typeof detail === "string" ? detail : msg;
}
