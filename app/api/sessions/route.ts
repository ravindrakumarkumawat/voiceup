import { NextRequest, NextResponse } from "next/server";
import { createSession, getSession, getAllTurns, cleanupSession, appendHistory } from "@/lib/redis";
import { sanitizeTraitIds } from "@/lib/traits";
import { scoreSession } from "@/lib/scoring";
import { SCENARIOS } from "@/lib/scenarios";
import { nanoid } from "@/lib/utils";

export const runtime = "nodejs";

// POST /api/sessions — start a session
export async function POST(req: NextRequest) {
  try {
    const { scenario_id, alter_ego_id, mode, trait_ids } = await req.json();
    // Traits only shape the conversation in Alter Ego mode
    const traitIds = mode === "alter_ego" ? sanitizeTraitIds(trait_ids) : [];

    const scenario = SCENARIOS.find(s => s.id === scenario_id);
    if (!scenario) return NextResponse.json({ error: "Scenario not found" }, { status: 404 });

    const sessionId = nanoid();

    await createSession(sessionId, {
      scenarioId: scenario_id,
      alterEgoId: alter_ego_id,
      traitIds,
      mode: mode ?? "improv",
      personaName: scenario.personaName,
      accent: scenario.accent,
      startedAt: Date.now(),
      turnCount: 0,
    });
    // The persona speaks first — keep that line in the LLM's history so it doesn't re-introduce itself
    await appendHistory(sessionId, "assistant", scenario.activationPhrase);

    return NextResponse.json({
      session_id: sessionId,
      activation_phrase: scenario.activationPhrase,
      persona_name: scenario.personaName,
      accent: scenario.accent,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to start session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/sessions — end session and score it
export async function DELETE(req: NextRequest) {
  try {
    const { session_id, trait_ids } = await req.json();

    const [turns, meta] = await Promise.all([getAllTurns(session_id), getSession(session_id)]);
    // Prefer the traits recorded at session start; fall back to what the client sent
    const traitIds = meta?.traitIds?.length ? meta.traitIds : sanitizeTraitIds(trait_ids);
    const result = scoreSession(turns, traitIds);

    await cleanupSession(session_id);

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to end session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
