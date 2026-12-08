"use client";
import { useRef, useState } from "react";
import { Upload, Loader2, Check, FileText, ClipboardPaste, Users, AlertCircle, Sparkles, X } from "lucide-react";
import { useStore } from "@/store";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import type { ParsedScript } from "@/lib/script";

const EXAMPLE = `SARAH: Hi! Is this seat taken?
TOM: No, go ahead. I'm Tom, by the way.
SARAH: Sarah. I've seen you here before — you always order the same thing.
TOM: Guilty. Flat white, every day.`;

export function ScriptScreen() {
  const { setScreen, activeScript, setActiveScript, setSelectedMode } = useStore();
  const [parsed, setParsed]     = useState<ParsedScript | null>(activeScript);
  const [role, setRole]         = useState<string | null>(activeScript?.userCharacter ?? null);
  const [pasted, setPasted]     = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleResult = async (res: Response) => {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `Couldn't read the script (${res.status})`);
    const script = body as ParsedScript;
    setParsed(script);
    // Default to the character with the second-most lines — usually the "other" lead
    setRole(script.characters[1] ?? script.characters[0] ?? null);
  };

  const upload = async (file: File) => {
    setLoading(true); setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      await handleResult(await fetch("/api/scripts", { method: "POST", body: form }));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const parseText = async (text: string, title: string) => {
    setLoading(true); setError(null);
    try {
      await handleResult(await fetch("/api/scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title }),
      }));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  };

  const save = () => {
    if (!parsed || !role) return;
    setActiveScript({ ...parsed, userCharacter: role });
    setSelectedMode("script");
    setScreen("home");
  };

  const countFor = (c: string) => parsed?.lines.filter(l => l.character === c).length ?? 0;
  const myLines = parsed && role ? countFor(role) : 0;

  return (
    <div className="min-h-screen hero-glow">
      <PageHeader title="Script mode" subtitle="Rehearse your lines — the AI reads everyone else's" onBack={() => setScreen("home")} />

      <div className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
        {/* ── Step 1: add a script ─────────────────────────────── */}
        <section className="glass p-5 flex flex-col gap-4">
          <CardHead step={1} icon={FileText} title="Add your script"
            description="Upload a PDF or text file, or paste the scene below." />

          <input ref={fileRef} type="file" accept=".pdf,.txt,application/pdf,text/plain" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); }} />
          <button onClick={() => fileRef.current?.click()} disabled={loading}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) upload(f); }}
            className={cn("group w-full py-8 rounded-2xl border border-dashed flex flex-col items-center gap-3 transition-colors disabled:opacity-60",
              dragging ? "border-pink-400/70 bg-primary/10" : "border-white/15 bg-white/[0.02] hover:border-primary/50 hover:bg-white/[0.04]")}>
            <span className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-lg bg-gradient-to-br from-primary to-pink-500 group-hover:scale-105 transition-transform">
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
            </span>
            <span className="text-sm font-medium">{loading ? "Reading script…" : dragging ? "Drop to upload" : "Choose a file or drag it here"}</span>
            <span className="text-xs text-muted-foreground">PDF or .txt · max 5 MB</span>
          </button>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <div className="h-px flex-1 bg-white/10" />or paste it<div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="relative">
            <textarea value={pasted} onChange={e => setPasted(e.target.value)} rows={6} placeholder={EXAMPLE}
              className="w-full px-4 py-3 rounded-2xl bg-white/5 border border-white/10 text-sm font-mono leading-relaxed placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-ring resize-y" />
            {pasted && (
              <button onClick={() => setPasted("")} aria-label="Clear pasted text"
                className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Use <code className="font-mono text-foreground/80 bg-white/5 rounded px-1.5 py-0.5">NAME: line</code> per line, or screenplay format.
            </p>
            <div className="flex gap-2 sm:flex-shrink-0">
              {!pasted && (
                <button onClick={() => parseText(EXAMPLE, "Coffee shop (sample)")} disabled={loading}
                  className="flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border border-white/10 bg-white/5 text-sm font-medium hover:bg-white/10 transition-colors disabled:opacity-50">
                  <Sparkles className="w-4 h-4" />Try a sample
                </button>
              )}
              <button onClick={() => parseText(pasted, "Pasted script")} disabled={loading || !pasted.trim()}
                className={cn("flex-1 sm:flex-none whitespace-nowrap flex items-center justify-center gap-1.5 h-10 px-5 rounded-full text-sm font-semibold transition-all",
                  pasted.trim() ? "tab-active text-white hover:brightness-110" : "bg-white/5 border border-white/10 text-muted-foreground cursor-not-allowed")}>
                <ClipboardPaste className="w-4 h-4" />Read script
              </button>
            </div>
          </div>
        </section>

        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm rounded-xl px-4 py-3 bg-destructive/10 text-destructive border border-destructive/20">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />{error}
          </p>
        )}

        {/* ── Step 2: pick a role ──────────────────────────────── */}
        {parsed && (
          <section className="glass p-5 flex flex-col gap-5">
            <CardHead step={2} icon={Users} title="Pick your part"
              description={`${parsed.title} · ${parsed.lines.length} lines · ${parsed.characters.length} characters`} />

            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who are you playing?">
              {parsed.characters.map(c => (
                <button key={c} role="radio" aria-checked={role === c} onClick={() => setRole(c)}
                  className={cn("flex items-center gap-2 px-4 py-1.5 rounded-full border text-sm font-medium transition-colors",
                    role === c ? "chip-active text-white" : "border-white/10 text-muted-foreground hover:text-foreground hover:border-white/20")}>
                  {c}<span className={cn("text-xs", role === c ? "text-white/70" : "text-muted-foreground/70")}>{countFor(c)}</span>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 max-h-72 overflow-y-auto overscroll-contain p-3 flex flex-col gap-1">
              {parsed.lines.slice(0, 40).map((l, i) => {
                const mine = l.character === role;
                return (
                  <div key={i} className={cn("rounded-xl px-3 py-2 text-sm border-l-2",
                    mine ? "bg-primary/10 border-pink-400" : "border-transparent")}>
                    <p className={cn("text-[11px] font-semibold uppercase tracking-wider mb-0.5", mine ? "text-pink-300" : "text-muted-foreground")}>
                      {l.character}{mine && " · you"}
                    </p>
                    <p className={mine ? "text-foreground" : "text-muted-foreground"}>{l.text}</p>
                  </div>
                );
              })}
              {parsed.lines.length > 40 && <p className="text-xs text-muted-foreground px-3 py-2">…and {parsed.lines.length - 40} more lines</p>}
            </div>

            <button onClick={save} disabled={!role || myLines === 0}
              className="w-full sm:w-auto sm:self-end flex items-center justify-center gap-2 h-11 px-6 rounded-full tab-active text-white text-sm font-semibold hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              <Check className="w-4 h-4" />Use this script{role ? ` as ${role} · ${myLines} lines` : ""}
            </button>
          </section>
        )}
      </div>
    </div>
  );
}

function CardHead({ step, icon: Icon, title, description }: {
  step: number; icon: typeof FileText; title: string; description: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] uppercase tracking-widest text-muted-foreground">Step {step}</p>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
      </div>
    </div>
  );
}
