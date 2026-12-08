import { NextRequest, NextResponse } from "next/server";
import { getApiKeyFromHeaders, getLLMProvider } from "@/lib/providers/factory";
import { TRAIT_OPTIONS, sanitizeTraitIds, traitsFromIds } from "@/lib/traits";

export const runtime = "nodejs";
export const maxDuration = 30;


const SYNTHESIS_PROMPT = (answers: Record<string, string>) => `
You are a communication coach. Based on these answers, pick exactly 4 traits from the list that would most transform this person's communication.

ANSWERS:
- Name for alter ego: ${answers.name}
- Person they admire: ${answers.admired_person}
- What they'd change in 1 month: ${answers.change_in_one_month}
- Worst communication habit: ${answers.worst_communication_habit}
- Energy style: ${answers.energy_level}

AVAILABLE TRAITS (pick 4 by id):
${TRAIT_OPTIONS.map(t => `- ${t.id}: ${t.label} — ${t.description}`).join("\n")}

Respond with ONLY a JSON array of 4 trait ids. Example: ["silence_tolerance","filler_word_reduction","sentence_completion","confident_opener"]
`;

export async function POST(req: NextRequest) {
  try {
    const apiKey = getApiKeyFromHeaders(req.headers);
    const llm = getLLMProvider(apiKey);
    // The wizard posts { answers: {...} }; accept a bare object too
    const body = await req.json();
    const answers: Record<string, string> = body?.answers ?? body ?? {};

    let selectedIds: string[] = [];

    try {
      let raw = "";
      await llm.streamChat(
        [{ role: "user", content: SYNTHESIS_PROMPT(answers) }],
        (token) => { raw += token; },
      );
      const match = raw.match(/\[[\s\S]*?\]/);
      if (match) selectedIds = JSON.parse(match[0]);
    } catch (err) {
      console.error("[alter-egos] trait synthesis failed, using defaults:", err);
    }

    // Only known ids; top up to exactly 4 if the model returned fewer
    const validIds = sanitizeTraitIds(selectedIds);
    for (const t of TRAIT_OPTIONS) {
      if (validIds.length >= 4) break;
      if (!validIds.includes(t.id)) validIds.push(t.id);
    }
    const traits = traitsFromIds(validIds);

    return NextResponse.json({
      id: `ae_${Date.now()}`,
      name: answers.name?.trim() || "My Alter Ego",
      traits,
      created_at: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create alter ego";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
