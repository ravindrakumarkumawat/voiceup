"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, ArrowUp, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic, HAPTIC } from "@/lib/haptics";

export type TalkState = "idle" | "listening" | "thinking" | "speaking";

const BARS = 22;   // per side

interface Props {
  state: TalkState;
  latched: boolean;                       // tap mode (mic stays on until next tap)
  disabled: boolean;
  levelRef: React.MutableRefObject<number>;
  from: string;                           // persona gradient
  to: string;
  personaName: string;
  error: string | null;
  onPointerDown: () => void;
  onPointerUp: () => void;
  onCancel: () => void;
}

/**
 * Voice control: round mic button with a live waveform either side.
 *  · listening → bars follow your mic level, scrolling outward from the button
 *  · speaking  → bars stay still (the waveform is only ever *your* voice; the orb shows the persona talking)
 *  · thinking  → a soft travelling pulse
 * Haptics on start / send / reply / error (where the device supports it).
 */
export function TalkControl({ state, latched, disabled, levelRef, from, to, personaName, error,
                              onPointerDown, onPointerUp, onCancel }: Props) {
  const leftRef  = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const haloRef  = useRef<HTMLSpanElement>(null);
  const [recMs, setRecMs] = useState(0);

  // ── Waveform + halo animation (direct DOM writes — no re-renders) ──────────
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const history = new Array<number>(BARS).fill(0);
    let raf = 0, last = 0, smooth = 0, t = 0;

    const paint = (heights: number[]) => {
      for (const side of [leftRef.current, rightRef.current]) {
        if (!side) continue;
        const bars = side.children;
        for (let i = 0; i < BARS; i++) {
          // index 0 = next to the button; left side is mirrored via flex-row-reverse
          const h = heights[i];
          (bars[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.08, Math.min(1, h))})`;
        }
      }
    };

    const tick = (now: number) => {
      const dt = now - last;
      t += 1 / 60;
      if (state === "listening") {
        smooth += (levelRef.current - smooth) * 0.35;
        if (dt > 45) {                       // push a new sample ~22×/s → scrolls outward
          last = now;
          history.pop();
          history.unshift(Math.min(1, smooth * 1.6 + 0.08));
        }
        paint(history.map((h, i) => h * (1 - i / (BARS * 1.6))));
        if (haloRef.current) haloRef.current.style.transform = `scale(${1 + smooth * 0.6})`;
      } else if (state === "thinking") {
        const pos = (t * 14) % (BARS + 6);
        paint(Array.from({ length: BARS }, (_, i) => 0.14 + 0.4 * Math.max(0, 1 - Math.abs(i - pos) / 3)));
      } else {
        paint(new Array(BARS).fill(0.08));
        if (haloRef.current) haloRef.current.style.transform = "";
      }
      if (!reduce || state === "listening") raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, levelRef]);

  // ── Recording timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (state !== "listening") { setRecMs(0); return; }
    const start = Date.now();
    const id = setInterval(() => setRecMs(Date.now() - start), 200);
    return () => clearInterval(id);
  }, [state]);

  // ── Haptics on state changes ───────────────────────────────────────────────
  const prev = useRef<TalkState>(state);
  useEffect(() => {
    const p = prev.current;
    if (state === "listening" && p !== "listening") haptic(HAPTIC.start);
    if (p === "listening" && state === "thinking") haptic(HAPTIC.send);
    if (state === "speaking" && p !== "speaking") haptic(HAPTIC.reply);
    prev.current = state;
  }, [state]);
  useEffect(() => { if (error) haptic(HAPTIC.error); }, [error]);

  const listening = state === "listening";
  const barColor = listening ? "linear-gradient(to top, #ef4444, #f472b6)" : `linear-gradient(to top, ${from}, ${to})`;
  const secs = Math.floor(recMs / 1000);

  const label = listening ? (latched ? "Tap to send" : "Release to send")
    : state === "thinking" ? `${personaName} is thinking…`
    : state === "speaking" ? "Tap to interrupt"
    : "Tap to talk";

  // A render helper (not a component) so the bar elements are never remounted on re-render
  const bars = (side: "left" | "right") => (
    <div ref={side === "left" ? leftRef : rightRef} aria-hidden
      className={cn("flex-1 h-14 flex items-center gap-[3px] min-w-0 overflow-hidden",
        side === "left" ? "flex-row-reverse" : "flex-row",
        state === "idle" || state === "speaking" ? "opacity-40" : "opacity-100", "transition-opacity duration-300")}
      style={{ maskImage: `linear-gradient(to ${side === "left" ? "left" : "right"}, black 55%, transparent)`,
               WebkitMaskImage: `linear-gradient(to ${side === "left" ? "left" : "right"}, black 55%, transparent)` }}>
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} className="w-[3px] h-full rounded-full flex-shrink-0 origin-center will-change-transform"
          style={{ background: barColor, transform: "scaleY(0.08)" }} />
      ))}
    </div>
  );

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className="w-full flex items-center gap-4">
        {bars("left")}

        <div className="relative flex-shrink-0 w-[84px] h-[84px] flex items-center justify-center">
          {/* Level-reactive halo while listening; breathing glow otherwise */}
          <span ref={haloRef} aria-hidden
            className={cn("absolute inset-0 rounded-full transition-opacity duration-300",
              listening ? "opacity-100" : state === "idle" ? "opacity-60 talk-breathe" : "opacity-0")}
            style={{ background: listening ? "radial-gradient(circle, rgba(239,68,68,0.45), transparent 70%)"
                                           : `radial-gradient(circle, ${from}66, transparent 70%)` }} />
          {listening && <span aria-hidden className="absolute inset-0 rounded-full border-2 border-red-400/60 talk-ping" />}

          <button
            onPointerDown={e => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); onPointerDown(); }}
            onPointerUp={e => { if (e.button !== 0) return; onPointerUp(); }}
            onPointerCancel={onCancel}
            onContextMenu={e => e.preventDefault()}
            disabled={disabled}
            aria-label={label}
            aria-pressed={listening}
            className={cn("relative w-[72px] h-[72px] rounded-full flex items-center justify-center text-white touch-none",
              "transition-[transform,box-shadow,background] duration-200 active:scale-95",
              "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30",
              "disabled:cursor-not-allowed",
              listening ? "scale-105" : "hover:scale-105")}
            style={{
              background: listening ? "linear-gradient(135deg, #ef4444, #ec4899)" : `linear-gradient(135deg, ${from}, ${to})`,
              boxShadow: listening ? "0 12px 40px -8px rgba(239,68,68,0.8), inset 0 1px 0 rgba(255,255,255,0.3)"
                                   : `0 12px 36px -10px ${from}, inset 0 1px 0 rgba(255,255,255,0.25)`,
              opacity: disabled && state !== "thinking" ? 0.5 : 1,
            }}>
            {state === "thinking" ? <Loader2 className="w-7 h-7 animate-spin" />
              : listening && latched ? <ArrowUp className="w-7 h-7" strokeWidth={2.5} />
              : <Mic className="w-7 h-7" />}
          </button>
        </div>

        {bars("right")}
      </div>

      <div className="h-10 flex flex-col items-center justify-start text-center" aria-live="polite">
        <p className={cn("text-sm font-semibold flex items-center gap-2", listening ? "text-red-300" : "text-foreground")}>
          {listening && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden />}
          {label}
          {listening && <span className="font-mono text-xs text-muted-foreground tabular-nums">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>}
        </p>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          {listening && latched ? "Tap again when you're done"
            : listening ? "Let go when you're done"
            : <>Tap to start, tap to send — or hold · <kbd className="px-1.5 py-0.5 rounded border border-white/15 bg-white/5 font-mono">Space</kbd></>}
        </p>
      </div>
    </div>
  );
}
