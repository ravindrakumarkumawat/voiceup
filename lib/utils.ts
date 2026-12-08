import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function nanoid(): string {
  return Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m === 0 ? `${s}s` : `${m}m ${s % 60}s`;
}

export function scoreToGrade(score: number): string {
  if (score >= 90) return "S";
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  return "F";
}

/** XP needed to reach each level (index matches xpToLevel().index) */
export const LEVEL_MIN_XP = [0, 500, 1500, 3500, 7000] as const;

export function xpToLevel(xp: number): { name: string; nextXp: number; progress: number; index: number } {
  const levels = [
    { name: "Wallflower",        min: 0 },
    { name: "Small Talker",      min: 500 },
    { name: "Conversationalist", min: 1500 },
    { name: "Smooth Talker",     min: 3500 },
    { name: "Silver Tongue",     min: 7000 },
  ];
  let i = levels.length - 1;
  while (i > 0 && xp < levels[i].min) i--;
  const next = levels[i + 1]?.min ?? levels[i].min + 10000;
  const progress = Math.round(((xp - levels[i].min) / (next - levels[i].min)) * 100);
  return { name: levels[i].name, nextXp: next, progress, index: i };
}
