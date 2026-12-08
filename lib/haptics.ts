"use client";
/**
 * Tiny haptic helper. Uses the Vibration API (Android Chrome / Firefox).
 * iOS Safari has no vibration API, so this is a silent no-op there.
 */
export const HAPTIC = {
  start:  14,               // mic opens
  send:   [10, 50, 10],     // turn sent
  reply:  6,                // persona starts talking
  error:  [30, 40, 30],     // too short / mic problem
} as const;

export function haptic(pattern: number | readonly number[]): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try { navigator.vibrate(pattern as number | number[]); } catch { /* ignore */ }
}
