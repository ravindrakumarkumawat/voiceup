"use client";
/**
 * Start a session from the current store selection (scenario, mode, alter ego, script).
 * Shared by Home "Start" and Debrief "Try again".
 */
import { useStore } from "@/store";

export async function beginSession(): Promise<void> {
  const { selectedScenario, selectedMode, selectedAlterEgo, activeScript,
          clearSession, startSession, setScreen } = useStore.getState();
  if (!selectedScenario) throw new Error("Pick a scenario first.");

  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      scenario_id: selectedScenario.id,
      mode: selectedMode,
      ...(selectedMode === "alter_ego" && selectedAlterEgo
        ? { alter_ego_id: selectedAlterEgo.id, trait_ids: selectedAlterEgo.traits.map(t => t.id) }
        : {}),
      ...(selectedMode === "script" && activeScript ? { script: activeScript } : {}),
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Failed to start session (${res.status})`);
  }
  const data = await res.json();
  clearSession();
  startSession(data.session_id, data.activation_phrase ?? null, data.cue ?? null);
  setScreen("session");   // straight into the conversation — no countdown
}
