"use client";
import { create } from "zustand";
import { DEFAULT_LOOK, type UserLook } from "@/lib/avatars";
import { persist } from "zustand/middleware";
import type { Scenario } from "@/lib/scenarios";
import type { ActiveScript } from "@/lib/script";
import type { SessionStats } from "@/lib/scoring";

/** One finished session, kept in the browser for the progress dashboard */
export interface SessionRecord {
  id: string;
  endedAt: number;
  scenarioId: string;
  scenarioTitle: string;
  mode: "improv" | "script" | "alter_ego";
  score: number | null;
  xpEarned: number;
  durationMs: number;
  stats: SessionStats;
}

const MAX_HISTORY = 300;

/** Local calendar day as YYYY-MM-DD (streaks follow the user's timezone, not UTC) */
function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type Screen = "home" | "settings" | "alter-ego" | "script" | "dashboard" | "session";

export interface AlterEgo {
  id: string;
  name: string;
  traits: Array<{ id: string; label: string; description: string }>;
}

export interface DebriefData {
  alignmentScore: number | null;
  stats?: SessionStats;
  traitScores: Record<string, number>;
  moments: Array<{ type: "best"|"worst"; reason: string; turnIndex: number; snippet: string }>;
  xpEarned: number;
  turnCount: number;
  durationMs: number;
}

interface AppState {
  // Navigation
  screen: Screen;
  setScreen: (s: Screen) => void;

  // User settings (persisted)
  apiKey: string;
  setApiKey: (k: string) => void;
  elevenLabsKey: string;              // optional — natural persona voices
  setElevenLabsKey: (k: string) => void;
  totalXp: number;
  /** The user's own avatar (hairstyle / colours) — expression and accessories come from their level */
  avatarLook: UserLook;
  setAvatarLook: (l: UserLook) => void;
  streakDays: number;
  lastPracticeDay: string | null;   // YYYY-MM-DD of the last session with at least one turn
  addXp: (xp: number) => void;
  /** Call when a session with at least one spoken turn ends: same day keeps, next day +1, gap resets to 1 */
  recordPractice: () => void;

  // Session selection
  selectedScenario: Scenario | null;
  setSelectedScenario: (s: Scenario | null) => void;
  selectedMode: "improv" | "script" | "alter_ego";
  setSelectedMode: (m: "improv" | "script" | "alter_ego") => void;
  selectedAlterEgo: AlterEgo | null;
  setSelectedAlterEgo: (a: AlterEgo | null) => void;
  activeScript: ActiveScript | null;  // persisted so "Try again" and reloads keep it
  setActiveScript: (s: ActiveScript | null) => void;

  // Progress history (persisted)
  history: SessionRecord[];
  addHistory: (r: SessionRecord) => void;
  /** Wipe XP, streak and session history (keys and alter ego are kept) */
  resetProgress: () => void;

  // Active session
  sessionId: string | null;
  activationPhrase: string | null;
  scriptCue: string | null;           // script mode: the user's next line
  startSession: (id: string, phrase: string | null, cue?: string | null) => void;
  clearSession: () => void;

  // Debrief
  debrief: DebriefData | null;
  setDebrief: (d: DebriefData) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      screen: "home",
      setScreen: (screen) => set({ screen }),

      apiKey: "",
      setApiKey: (apiKey) => set({ apiKey }),
      elevenLabsKey: "",
      setElevenLabsKey: (elevenLabsKey) => set({ elevenLabsKey }),
      totalXp: 0,
      avatarLook: DEFAULT_LOOK,
      setAvatarLook: (avatarLook) => set({ avatarLook }),
      streakDays: 0,
      lastPracticeDay: null,
      addXp: (xp) => set((s) => ({ totalXp: s.totalXp + xp })),
      recordPractice: () => set((s) => {
        const today = localDay();
        if (s.lastPracticeDay === today) return { streakDays: Math.max(s.streakDays, 1) };
        const y = new Date(); y.setDate(y.getDate() - 1);
        const continued = s.lastPracticeDay === localDay(y);
        return { streakDays: continued ? s.streakDays + 1 : 1, lastPracticeDay: today };
      }),

      selectedScenario: null,
      setSelectedScenario: (selectedScenario) => set({ selectedScenario }),
      selectedMode: "improv",
      setSelectedMode: (selectedMode) => set({ selectedMode }),
      selectedAlterEgo: null,
      setSelectedAlterEgo: (selectedAlterEgo) => set({ selectedAlterEgo }),
      activeScript: null,
      setActiveScript: (activeScript) => set({ activeScript }),

      history: [],
      addHistory: (r) => set((s) => ({ history: [...s.history, r].slice(-MAX_HISTORY) })),
      resetProgress: () => set({ history: [], totalXp: 0, streakDays: 0, lastPracticeDay: null }),

      sessionId: null,
      activationPhrase: null,
      scriptCue: null,
      startSession: (sessionId, activationPhrase, scriptCue = null) => set({ sessionId, activationPhrase, scriptCue }),
      clearSession: () => set({ sessionId: null, activationPhrase: null, scriptCue: null }),

      debrief: null,
      setDebrief: (debrief) => set({ debrief }),
    }),
    {
      name: "voiceup-store",
      // Only persist user settings + XP, not active session state
      partialize: (s) => ({
        apiKey: s.apiKey,
        totalXp: s.totalXp,
        avatarLook: s.avatarLook,
        streakDays: s.streakDays,
        lastPracticeDay: s.lastPracticeDay,
        selectedAlterEgo: s.selectedAlterEgo,
        elevenLabsKey: s.elevenLabsKey,
        activeScript: s.activeScript,
        history: s.history,
      }),
    },
  ),
);

// Screenshot builds only (npm run screenshots sets this at build time; it's compiled out otherwise)
if (process.env.NEXT_PUBLIC_SCREENSHOTS === "1" && typeof window !== "undefined") {
  (window as unknown as { __store: typeof useStore }).__store = useStore;
}
