"use client";
import { useRef, useState } from "react";
import { ArrowLeft, Upload, Loader2, Check } from "lucide-react";
import { useStore } from "@/store";
import { cn } from "@/lib/utils";
import type { ParsedScript } from "@/lib/script";

const EXAMPLE = `SARAH: Hi! Is this seat taken?
TOM: No, go ahead. I'm Tom, by the way.
SARAH: Sarah. I've seen you here before — you always order the same thing.
TOM: Guilty. Flat white, every day.`;

export function ScriptScreen() {
  const { setScreen, activeScript, setActiveScript, setSelectedMode } = useStore();
  const [parsed, setParsed]   = useState<ParsedScript | null>(activeScript);
  const [role, setRole]       = useState<string | null>(activeScript?.userCharacter ?? null);
  const [pasted, setPasted]   = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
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

  const parsePasted = async () => {
    setLoading(true); setError(null);
    try {
      await handleResult(await fetch("/api/scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: pasted, title: "Pasted script" }),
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

  const myLines = parsed && role ? parsed.lines.filter(l => l.character === role).length : 0;

  return (
    <div className="max-w-lg mx-auto px-4 py-8 flex flex-col gap-6 page-enter">
      <div className="flex items-center gap-3">
        <button onClick={() => setScreen("home")} aria-label="Back" className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-xl font-bold">Script mode</h2>
          <p className="text-sm text-muted-foreground">Rehearse your lines — the AI reads everyone else's.</p>
        </div>
      </div>

      {/* Upload */}
      <div className="glass p-5 flex flex-col gap-3">
        <p className="font-semibold">Upload a script</p>
        <input ref={fileRef} type="file" accept=".pdf,.txt,application/pdf,text/plain" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); }} />
        <button onClick={() => fileRef.current?.click()} disabled={loading}
          className="w-full py-6 rounded-lg border-2 border-dashed border-border hover:border-primary/50 text-muted-foreground hover:text-foreground transition-colors flex flex-col items-center gap-2 disabled:opacity-50">
          {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
          <span className="text-sm">{loading ? "Reading script…" : "Choose a PDF or .txt file (max 5 MB)"}</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />or paste it<div className="h-px flex-1 bg-border" />
        </div>
        <textarea value={pasted} onChange={e => setPasted(e.target.value)} rows={6} placeholder={EXAMPLE}
          className="w-full px-3 py-2 rounded-lg bg-muted/50 border border-border text-sm font-mono placeholder-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-ring" />
        <button onClick={parsePasted} disabled={loading || !pasted.trim()}
          className="py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 disabled:opacity-40 disabled:cursor-not-allowed">
          Read pasted script
        </button>
        <p className="text-xs text-muted-foreground">
          Works with <span className="font-mono">NAME: line</span> on each line, or standard screenplay format (name in capitals above the dialogue).
        </p>
      </div>

      {error && <p className="text-destructive text-sm glass p-3">{error}</p>}

      {/* Pick a role */}
      {parsed && (
        <div className="glass p-5 flex flex-col gap-4">
          <div>
            <p className="font-semibold truncate">{parsed.title}</p>
            <p className="text-xs text-muted-foreground">{parsed.lines.length} lines · {parsed.characters.length} characters</p>
          </div>

          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Who are you playing?</p>
            <div className="flex flex-wrap gap-2">
              {parsed.characters.map(c => (
                <button key={c} onClick={() => setRole(c)}
                  className={cn("px-3 py-1.5 rounded-full border text-sm transition-colors",
                    role === c ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/40")}>
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto flex flex-col gap-1.5 text-sm pr-1">
            {parsed.lines.slice(0, 30).map((l, i) => (
              <p key={i} className={cn(l.character === role ? "text-foreground" : "text-muted-foreground")}>
                <span className={cn("font-semibold text-xs mr-2", l.character === role ? "text-primary" : "")}>{l.character}</span>
                {l.text}
              </p>
            ))}
            {parsed.lines.length > 30 && <p className="text-xs text-muted-foreground">…and {parsed.lines.length - 30} more lines</p>}
          </div>

          <button onClick={save} disabled={!role || myLines === 0}
            className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-40 flex items-center justify-center gap-2">
            <Check className="w-4 h-4" />Use this script{role ? ` as ${role} (${myLines} lines)` : ""}
          </button>
        </div>
      )}
    </div>
  );
}
