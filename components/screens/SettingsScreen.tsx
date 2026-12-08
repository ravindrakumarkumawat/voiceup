"use client";
import { useState } from "react";
import { Eye, EyeOff, ExternalLink, KeyRound, AudioLines, Check, Loader2, ShieldCheck, AlertCircle, Trash2, Database, CircleDot, Palette, RefreshCw } from "lucide-react";
import { useStore } from "@/store";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/PageHeader";
import { PersonaAvatar } from "@/components/ui/PersonaAvatar";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { usePortraits, isOpenAIKey, clearPortraits, retryPortraits, disablePortraits } from "@/lib/portraits";
import { PERSONA_PROMPTS } from "@/lib/portrait-prompts";
import { xpToLevel } from "@/lib/utils";

// Most specific prefix first — "sk-ant-" must win over "sk-"
const PROVIDERS = [
  { id: "groq",      name: "Groq",      prefix: "gsk_",    url: "https://console.groq.com/keys",                 note: "Free · recommended" },
  { id: "anthropic", name: "Anthropic", prefix: "sk-ant-", url: "https://console.anthropic.com/settings/keys",   note: "Chat only", title: "Anthropic has no speech-to-text — you'll also need a Groq or OpenAI key for voice" },
  { id: "openai",    name: "OpenAI",    prefix: "sk-",     url: "https://platform.openai.com/api-keys",          note: "Paid" },
] as const;

type KeyCheck = { state: "idle" | "checking" | "ok" | "warn" | "error"; detail?: string };

async function verify(kind: "llm" | "elevenlabs", key: string): Promise<KeyCheck> {
  try {
    const res = await fetch("/api/keys/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(kind === "llm" ? { "x-api-key": key } : { "x-elevenlabs-key": key }) },
      body: JSON.stringify({ kind }),
    });
    const d = await res.json();
    return { state: d.ok ? (d.warn ? "warn" : "ok") : "error", detail: d.detail };
  } catch (e) {
    return { state: "error", detail: e instanceof Error ? e.message : String(e) };
  }
}

export function SettingsScreen() {
  const { setScreen, apiKey, setApiKey, elevenLabsKey, setElevenLabsKey, history, totalXp, resetProgress } = useStore();

  return (
    <div className="min-h-screen hero-glow">
      <PageHeader title="Settings" subtitle="Keys stay in this browser" onBack={() => setScreen("home")} />

      <div className="max-w-3xl mx-auto px-4 py-8 flex flex-col gap-6">
        <KeyCard
          icon={KeyRound}
          title="AI key"
          required
          description="Powers speech-to-text and the persona's replies. Groq is free and fast — the best place to start."
          value={apiKey}
          placeholder="Paste a Groq, OpenAI or Anthropic key"
          onSave={setApiKey}
          verifyKind="llm"
          detect={k => PROVIDERS.find(p => k.startsWith(p.prefix))?.name}
          links={PROVIDERS.map(p => ({ label: p.name, note: p.note, url: p.url, title: "title" in p ? p.title : undefined }))}
        />

        <KeyCard
          icon={AudioLines}
          title="Natural voices"
          description="Optional. With an ElevenLabs key each persona speaks in a realistic voice from your ElevenLabs account. Without one, your browser's free voices are used."
          value={elevenLabsKey}
          placeholder="ElevenLabs API key (optional)"
          onSave={setElevenLabsKey}
          verifyKind="elevenlabs"
          detect={k => (k ? "ElevenLabs" : undefined)}
          links={[{ label: "ElevenLabs", note: "Free tier available", url: "https://elevenlabs.io/app/settings/api-keys" }]}
          emptyLabel="Using browser voices"
        />

        <PortraitsCard apiKey={apiKey} />

        <DataCard sessions={history.length} xp={totalXp} onReset={resetProgress} />

        <p className="flex items-start gap-2 text-xs text-muted-foreground px-1">
          <ShieldCheck className="w-4 h-4 flex-shrink-0 text-success" />
          Your keys are saved only in this browser&apos;s storage. They&apos;re sent with each request to the provider and never stored on our server.
        </p>
      </div>
    </div>
  );
}

function KeyCard({ icon: Icon, title, description, value, placeholder, onSave, verifyKind, detect, links, required, emptyLabel }: {
  icon: typeof KeyRound;
  title: string;
  description: string;
  value: string;
  placeholder: string;
  onSave: (k: string) => void;
  verifyKind: "llm" | "elevenlabs";
  detect: (k: string) => string | undefined;
  links: Array<{ label: string; note: string; url: string; title?: string }>;
  required?: boolean;
  emptyLabel?: string;
}) {
  const [input, setInput] = useState(value);
  const [show, setShow] = useState(false);
  const [check, setCheck] = useState<KeyCheck>({ state: "idle" });
  const trimmed = input.trim();
  const dirty = trimmed !== value;
  const detected = trimmed ? detect(trimmed) : undefined;

  const save = async () => {
    onSave(trimmed);
    if (!trimmed) { setCheck({ state: "idle" }); return; }
    setCheck({ state: "checking" });
    setCheck(await verify(verifyKind, trimmed));
  };
  const test = async () => {
    setCheck({ state: "checking" });
    setCheck(await verify(verifyKind, value));
  };

  const status = !value
    ? { label: required ? "Not set" : emptyLabel ?? "Not set", cls: required ? "border-warn/30 bg-warn/10 text-warn" : "border-white/10 bg-white/5 text-muted-foreground" }
    : { label: `${detect(value) ?? "Key"} connected`, cls: "border-success/30 bg-success/10 text-success" };

  return (
    <section className="glass p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
          <Icon className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-semibold">{title}</h2>
            <span className={cn("flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs", status.cls)}>
              <CircleDot className="w-3 h-3" />{status.label}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type={show ? "text" : "password"}
            value={input}
            onChange={e => { setInput(e.target.value); setCheck({ state: "idle" }); }}
            onKeyDown={e => { if (e.key === "Enter" && dirty) save(); }}
            placeholder={placeholder}
            autoComplete="off" spellCheck={false}
            className="w-full h-11 pl-4 pr-24 rounded-full bg-white/5 border border-white/10 text-sm font-mono placeholder:font-sans placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {detected && <span className="text-[11px] text-muted-foreground px-1.5">{detected}</span>}
            <button onClick={() => setShow(s => !s)} aria-label={show ? "Hide key" : "Show key"}
              className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10">
              {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
        {dirty ? (
          <button onClick={save}
            className="h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors">
            {trimmed ? "Save & test" : "Remove key"}
          </button>
        ) : value ? (
          <button onClick={test} disabled={check.state === "checking"}
            className="h-11 px-5 rounded-full border border-white/10 bg-white/5 text-sm font-medium hover:bg-white/10 transition-colors disabled:opacity-50">
            Test key
          </button>
        ) : null}
      </div>

      {check.state !== "idle" && (
        <p role="status" className={cn("flex items-start gap-2 text-sm rounded-xl px-3 py-2",
          check.state === "checking" && "text-muted-foreground",
          check.state === "ok" && "bg-success/10 text-success",
          check.state === "warn" && "bg-warn/10 text-warn",
          check.state === "error" && "bg-destructive/10 text-destructive")}>
          {check.state === "checking" ? <Loader2 className="w-4 h-4 animate-spin mt-0.5" />
            : check.state === "ok" ? <Check className="w-4 h-4 mt-0.5" /> : <AlertCircle className="w-4 h-4 mt-0.5" />}
          {check.state === "checking" ? "Checking with the provider…" : check.detail}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {links.map(l => (
          <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" title={l.title}
            className="group flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] pl-3 pr-2.5 py-1.5 text-xs hover:bg-white/10 transition-colors">
            <span className="font-medium">Get {/^[AEIOU]/i.test(l.label) ? "an" : "a"} {l.label} key</span>
            <span className="text-muted-foreground">{l.note}</span>
            <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
          </a>
        ))}
      </div>
    </section>
  );
}

function DataCard({ sessions, xp, onReset }: { sessions: number; xp: number; onReset: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <section className="glass p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
          <Database className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1">
          <h2 className="font-semibold">Your progress</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {sessions} session{sessions === 1 ? "" : "s"} and {xp} XP saved in this browser. Clearing browser data will remove them.
          </p>
        </div>
      </div>
      {done ? (
        <p className="text-sm text-success flex items-center gap-2"><Check className="w-4 h-4" />Progress reset.</p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-destructive">Delete all sessions, XP and your streak?</span>
          <button onClick={() => { onReset(); setDone(true); setConfirming(false); }}
            className="h-9 px-4 rounded-full bg-destructive text-destructive-foreground text-sm font-semibold">Yes, reset</button>
          <button onClick={() => setConfirming(false)} className="h-9 px-4 rounded-full border border-white/10 text-sm">Cancel</button>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)} disabled={sessions === 0 && xp === 0}
          className="self-start flex items-center gap-2 h-9 px-4 rounded-full border border-destructive/30 text-destructive text-sm hover:bg-destructive/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
          <Trash2 className="w-4 h-4" />Reset progress
        </button>
      )}
    </section>
  );
}

function PortraitsCard({ apiKey }: { apiKey: string }) {
  const { status, done, total, error, images } = usePortraits();
  const look = useStore(s => s.avatarLook);
  const level = useStore(s => xpToLevel(s.totalXp).index);
  const openai = isOpenAIKey(apiKey);
  const painted = Object.keys(images).length;

  const regenerate = async () => { await clearPortraits(); retryPortraits(apiKey, look, level, true); };
  const optedOut = openai && status === "off";

  return (
    <section className="glass p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
          <Palette className="w-5 h-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-semibold">Anime portraits</h2>
            <span className={cn("flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs",
              !openai || optedOut ? "border-white/10 bg-white/5 text-muted-foreground"
              : status === "working" ? "border-primary/30 bg-primary/10 text-primary"
              : status === "error" ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-success/30 bg-success/10 text-success")}>
              {status === "working" && openai ? <Loader2 className="w-3 h-3 animate-spin" /> : <CircleDot className="w-3 h-3" />}
              {!openai || optedOut ? "Using built-in avatars" : status === "working" ? `Painting ${done}/${total}` : status === "error" ? "Paused" : "AI portraits on"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {openai
              ? "With an OpenAI key, each persona and your avatar are painted as original shonen-style anime portraits — once, then saved in this browser (about 1–4¢ per image, on your key). A new one is painted when you level up or change your look."
              : "Add an OpenAI key above to have personas and your avatar painted as original shonen-style anime portraits. Without one, the built-in illustrated avatars are used."}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <UserAvatar size={40} />
        <span className="w-px h-6 bg-white/10 mx-1" />
        {Object.keys(PERSONA_PROMPTS).map(n => <PersonaAvatar key={n} name={n} size={36} />)}
      </div>

      {status === "working" && openai && (
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-pink-500 transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      )}
      {status === "error" && openai && error && (
        <p className="flex items-start gap-2 text-sm rounded-xl px-3 py-2 bg-destructive/10 text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />{error} The built-in avatars are used meanwhile.
        </p>
      )}

      {openai && (
        <div className="flex gap-2 flex-wrap">
          {optedOut && (
            <button onClick={() => retryPortraits(apiKey, look, level, true)}
              className="flex items-center gap-2 h-9 px-4 rounded-full tab-active text-white text-sm font-semibold">
              <Palette className="w-4 h-4" />Turn on AI portraits
            </button>
          )}
          {status === "error" && (
            <button onClick={() => retryPortraits(apiKey, look, level)}
              className="flex items-center gap-2 h-9 px-4 rounded-full tab-active text-white text-sm font-semibold">
              <RefreshCw className="w-4 h-4" />Retry
            </button>
          )}
          {painted > 0 && status !== "working" && (
            <button onClick={regenerate}
              className="flex items-center gap-2 h-9 px-4 rounded-full border border-white/10 bg-white/5 text-sm font-medium hover:bg-white/10">
              <RefreshCw className="w-4 h-4" />Repaint all
            </button>
          )}
          {painted > 0 && status !== "working" && (
            <button onClick={() => disablePortraits()}
              className="flex items-center gap-2 h-9 px-4 rounded-full border border-white/10 text-sm text-muted-foreground hover:text-foreground">
              <Trash2 className="w-4 h-4" />Use built-in avatars
            </button>
          )}
        </div>
      )}
    </section>
  );
}
