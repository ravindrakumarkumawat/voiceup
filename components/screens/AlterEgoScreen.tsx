"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, Check } from "lucide-react";
import { useStore } from "@/store";
import { cn } from "@/lib/utils";

const QUESTIONS = [
  {
    id: "archetype",
    question: "Who do you want to channel?",
    options: ["A magnetic storyteller who owns the room", "A calm, confident leader who commands respect",
              "A quick-witted playful spirit who never runs dry", "A warm connector who makes everyone feel seen"],
  },
  {
    id: "vocal_pace",
    question: "How do you want to speak?",
    options: ["Slow and deliberate — every word lands", "Energetic and punchy — keep them hooked",
              "Natural and conversational — no performance", "Measured and precise — clarity above all"],
  },
  {
    id: "silence_comfort",
    question: "What's your relationship with silence?",
    options: ["Own it — silence is power", "Fill it — energy never drops",
              "Match the other person's comfort", "Redirect — ask a great question"],
  },
  {
    id: "opener_style",
    question: "How do you open a conversation?",
    options: ["A bold, unexpected observation", "A genuine compliment or noticing",
              "A curious question they haven't been asked before", "A self-deprecating opener that disarms"],
  },
];

export function AlterEgoScreen() {
  const { apiKey, setSelectedAlterEgo: setAlterEgo, setScreen } = useStore();
  const [step, setStep]       = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [done, setDone]       = useState(false);

  const current = QUESTIONS[step];
  const isLast  = step === QUESTIONS.length - 1;

  const handleSelect = (option: string) => {
    const next = { ...answers, [current.id]: option };
    setAnswers(next);
    if (!isLast) {
      setTimeout(() => setStep(s => s + 1), 300);
    }
  };

  const handleBuild = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/alter-egos", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey ?? "" },
        body: JSON.stringify({ answers }),
      });
      if (!res.ok) throw new Error(await res.text());
      const ego = await res.json();
      setAlterEgo(ego);
      setDone(true);
      setTimeout(() => setScreen("home"), 1500);
    } catch (e: any) {
      setError(e.message ?? "Failed to build alter ego");
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center">
          <Check className="w-8 h-8 text-primary" />
        </div>
        <p className="text-lg font-semibold">Alter Ego Unlocked</p>
        <p className="text-muted-foreground text-sm">Taking you back…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col px-4 py-8 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <button onClick={() => step > 0 ? setStep(s => s - 1) : setScreen("home")}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Build Your Alter Ego</p>
          <div className="flex gap-1">
            {QUESTIONS.map((_, i) => (
              <div key={i} className={cn("h-1 flex-1 rounded-full transition-all duration-300",
                i <= step ? "bg-primary" : "bg-muted")} />
            ))}
          </div>
        </div>
      </div>

      {/* Question */}
      <div className="flex-1 flex flex-col gap-6">
        <div>
          <p className="text-xs text-muted-foreground mb-2">Question {step + 1} of {QUESTIONS.length}</p>
          <h2 className="text-2xl font-bold leading-snug">{current.question}</h2>
        </div>

        <div className="flex flex-col gap-3">
          {current.options.map(opt => {
            const selected = answers[current.id] === opt;
            return (
              <button key={opt} onClick={() => handleSelect(opt)}
                className={cn("text-left px-5 py-4 rounded-xl border transition-all duration-200 text-sm leading-relaxed",
                  selected ? "border-primary bg-primary/15 text-foreground" : "border-border bg-card hover:border-primary/50 hover:bg-primary/5 text-muted-foreground")}>
                {opt}
              </button>
            );
          })}
        </div>

        {isLast && answers[current.id] && (
          <div className="mt-auto pt-4">
            {error && <p className="text-destructive text-sm mb-3">{error}</p>}
            <button onClick={handleBuild} disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60">
              {loading ? <><Loader2 className="w-5 h-5 animate-spin" /> Building…</> : <>Build My Alter Ego <ArrowRight className="w-4 h-4" /></>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
