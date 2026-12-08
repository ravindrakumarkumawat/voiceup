"use client";
/**
 * The voice orb — the visual centre of the app.
 *   idle       slow breathe
 *   listening  scales with the live mic level (audio-reactive) + ripple rings
 *   thinking   faster swirl
 *   speaking   rhythmic pulse + ripple rings
 * Pure CSS + one rAF loop for the mic level; respects prefers-reduced-motion via globals.css.
 */
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface Props {
  state: OrbState;
  from: string;              // gradient colours (persona identity)
  to: string;
  size?: number;             // px
  levelRef?: React.MutableRefObject<number>;   // 0–1 mic level while listening
  className?: string;
  children?: React.ReactNode; // centred overlay (e.g. avatar initial)
}

export function Orb({ state, from, to, size = 220, levelRef, className, children }: Props) {
  const coreRef = useRef<HTMLDivElement>(null);

  // Audio-reactive scale while listening — written straight to the DOM, no re-renders
  useEffect(() => {
    if (state !== "listening" || !levelRef) {
      if (coreRef.current) coreRef.current.style.transform = "";
      return;
    }
    let raf = 0, smooth = 0;
    const tick = () => {
      smooth += (levelRef.current - smooth) * 0.25;
      if (coreRef.current) coreRef.current.style.transform = `scale(${1 + smooth * 0.22})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, levelRef]);

  const active = state === "listening" || state === "speaking";
  const ringColor = state === "listening" ? "#ef4444" : from;

  return (
    <div className={cn("relative flex items-center justify-center select-none", className)}
      style={{ width: size, height: size }} aria-hidden>
      {/* Glow */}
      <div className={cn("absolute inset-0 rounded-full blur-3xl transition-opacity duration-500",
        active ? "opacity-70" : "opacity-40")}
        style={{ background: `radial-gradient(circle, ${from} 0%, ${to} 45%, transparent 70%)` }} />

      {/* Ripple rings */}
      {active && [0, 0.7, 1.4].map(d => (
        <div key={d} className="absolute inset-[12%] rounded-full border-2 orb-ripple"
          style={{ borderColor: ringColor, animationDelay: `${d}s` }} />
      ))}

      {/* Core sphere */}
      <div ref={coreRef} className="absolute inset-[14%] transition-transform duration-75">
        <div className={cn("w-full h-full rounded-full overflow-hidden relative",
          state === "idle" && "orb-breathe", state === "speaking" && "orb-speak")}
          style={{
            background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.55) 0%, transparent 35%),
                         linear-gradient(145deg, ${from}, ${to})`,
            boxShadow: `inset -12px -16px 40px rgba(0,0,0,0.35), 0 0 60px ${from}55`,
          }}>
          {/* Swirl */}
          <div className={cn("absolute -inset-1/4 opacity-50 mix-blend-overlay",
            state === "thinking" ? "orb-spin-fast" : "orb-spin")}
            style={{ background: `conic-gradient(from 0deg, transparent, rgba(255,255,255,0.6), transparent 40%, ${to}, transparent 75%)` }} />
        </div>
      </div>

      {children && <div className="relative z-10">{children}</div>}
    </div>
  );
}
