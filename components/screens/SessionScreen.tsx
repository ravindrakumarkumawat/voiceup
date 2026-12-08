"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { X, Mic, MicOff, Loader2, Eye, EyeOff } from "lucide-react";
import { useStore } from "@/store";
import { useVoicePipeline } from "@/hooks/useVoicePipeline";
import { cn, formatDuration } from "@/lib/utils";
import { nanoid } from "@/lib/utils";

export function SessionScreen() {
  const { screen, setScreen, sessionId, activationPhrase, scriptCue, clearSession, selectedMode,
          selectedScenario, selectedAlterEgo, addXp, recordPractice, addHistory, setDebrief } = useStore();
  const isScript = selectedMode === "script";

  const [countdown, setCountdown] = useState(3);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [ending, setEnding]       = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [cue, setCue]             = useState<string | null>(scriptCue);   // script: user's next line
  const [scriptDone, setScriptDone] = useState(false);
  const [hideLines, setHideLines] = useState(false);                     // script: memorisation mode
  const startRef  = useRef(0);
  const timerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { isListening, isProcessing, isAISpeaking, silenceMs, turns, fillerTotal, turnNumber,
          startListening, stopListening, stopSpeaking } = useVoicePipeline({
    sessionId: sessionId ?? "",
    voice: selectedScenario?.voice,
    personaName: selectedScenario?.personaName,
    onScriptUpdate: ({ cue, complete }) => { setCue(cue); setScriptDone(complete); },
    openingLine: activationPhrase,
    active: screen === "session",
    onError: setError,
  });

  // Countdown
  useEffect(() => {
    if (screen !== "pre-session") return;
    if (countdown <= 0) { useStore.getState().setScreen("session"); return; }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [screen, countdown]);

  // Elapsed timer
  useEffect(() => {
    if (screen !== "session") return;
    startRef.current = Date.now();
    timerRef.current = setInterval(() => setElapsedMs(Date.now() - startRef.current), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [screen]);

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

    clearSession();
    setScreen("debrief");
  }, [sessionId, ending, turnNumber, elapsedMs, selectedAlterEgo, selectedMode, selectedScenario, stopSpeaking,
      addXp, recordPractice, addHistory, setDebrief, clearSession, setScreen]);

  // Pre-session
  if (screen === "pre-session") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-8 px-4">
        <div className="glass p-8 max-w-sm w-full text-center">
          <p className="text-muted-foreground text-sm mb-2">Starting in</p>
          <p className="text-7xl font-black text-primary tabular-nums">{countdown}</p>
        </div>
        {activationPhrase && (
          <div className="glass p-5 max-w-sm w-full text-center">
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Opening line</p>
            <p className="text-lg font-medium">"{activationPhrase}"</p>
          </div>
        )}
      </div>
    );
  }

  // Live session
  return (
    <div className="min-h-screen flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm font-medium">{selectedScenario?.personaName ?? "AI"}</span>
        </div>

        {/* HUD */}
        <div className="flex items-center gap-3 text-xs font-mono glass px-3 py-1.5 rounded-full">
          <span className="text-muted-foreground">⏱ {formatDuration(elapsedMs)}</span>
          <span className="text-muted-foreground">💬 {Math.floor(turns.length / 2)}</span>
          {fillerTotal > 0 && <span className="text-warn">🚨 {fillerTotal}</span>}
          {!isAISpeaking && silenceMs > 1000 && (
            <span className={silenceMs > 3000 ? "text-success" : "text-muted-foreground"}>
              🤫 {(silenceMs / 1000).toFixed(1)}s
            </span>
          )}
        </div>

        <button onClick={handleEnd} disabled={ending}
          className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-white/5 transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Transcript */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        {turns.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
            <p className="text-muted-foreground text-sm">{isScript ? "You start — say your first line" : "Hold the mic button and speak"}</p>
            <p className="text-muted-foreground/50 text-xs">Your conversation appears here</p>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={cn("flex gap-2 max-w-[85%]", t.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto")}>
            <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-1",
              t.role === "user" ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground")}>
              {t.role === "user" ? "Me" : (selectedScenario?.personaName?.[0] ?? "AI")}
            </div>
            <div className={cn("px-4 py-2.5 rounded-2xl text-sm leading-relaxed",
              t.role === "user" ? "bg-primary/15 rounded-tr-sm" : "bg-muted/50 rounded-tl-sm")}>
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

      {/* AI speaking indicator */}
      {isAISpeaking && (
        <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
          <div className="flex gap-0.5 h-4 items-end">
            {[0,1,2,3,4].map(i => (
              <div key={i} className="w-1 bg-primary rounded-full"
                style={{ height: "100%", animation: `waveform 0.6s ${i*0.1}s ease-in-out infinite alternate` }} />
            ))}
          </div>
          {selectedScenario?.personaName ?? "AI"} is speaking…
        </div>
      )}

      {/* Script cue */}
      {isScript && (
        <div className="mx-4 mb-2 glass p-3">
          {scriptDone ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-success">Script complete — nice work.</p>
              <button onClick={handleEnd} disabled={ending}
                className="text-sm px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-medium">See results</button>
            </div>
          ) : cue ? (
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
          ) : null}
        </div>
      )}

      {error && <p className="mx-4 mb-2 text-xs text-destructive glass p-3">{error}</p>}

      {/* Controls */}
      <div className="flex flex-col items-center gap-2 pb-10 pt-6 border-t border-border">
        <button
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); if (!isProcessing && !isAISpeaking) { setError(null); startListening(); } }}
          onPointerUp={() => stopListening()}
          onPointerCancel={() => stopListening()}
          disabled={isProcessing || ending || scriptDone}
          className={cn("relative w-20 h-20 rounded-full flex items-center justify-center transition-all select-none touch-none",
            isListening  && "bg-red-500 text-white",
            isProcessing && "bg-primary/50 text-primary-foreground cursor-not-allowed",
            !isListening && !isProcessing && "bg-secondary text-muted-foreground hover:bg-primary hover:text-primary-foreground",
          )}
          style={isListening ? { animation: "micRing 1.5s ease-in-out infinite" } : {}}
        >
          {isListening  && <span className="absolute inset-0 rounded-full border-2 border-red-400 opacity-50" style={{ animation: "micRing 1.5s ease-in-out infinite" }} />}
          {isProcessing ? <Loader2 className="w-8 h-8 animate-spin" /> : isListening ? <Mic className="w-8 h-8" /> : <MicOff className="w-8 h-8 opacity-60" />}
        </button>
        <p className="text-xs text-muted-foreground mt-8">
          {isListening ? "Release to send" : isProcessing ? "Processing…" : isAISpeaking ? "Listening…" : "Hold to speak"}
        </p>
        {ending && <p className="text-xs text-muted-foreground animate-pulse">Scoring session…</p>}
      </div>
    </div>
  );
}
