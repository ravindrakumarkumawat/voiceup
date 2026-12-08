"use client";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, ExternalLink } from "lucide-react";
import { useStore } from "@/store";
import { cn } from "@/lib/utils";

const PROVIDERS = [
  { name: "Groq (recommended — free)", prefix: "gsk_", url: "https://console.groq.com/keys", placeholder: "gsk_..." },
  { name: "OpenAI", prefix: "sk-", url: "https://platform.openai.com/api-keys", placeholder: "sk-..." },
  { name: "Anthropic / Claude", prefix: "sk-ant-", url: "https://console.anthropic.com/settings/keys", placeholder: "sk-ant-..." },
];

export function SettingsScreen() {
  const { setScreen, apiKey, setApiKey, elevenLabsKey, setElevenLabsKey } = useStore();
  const [elInput, setElInput] = useState(elevenLabsKey);
  const [elShow, setElShow]   = useState(false);
  const [elSaved, setElSaved] = useState(false);
  const saveEleven = () => {
    setElevenLabsKey(elInput.trim());
    setElSaved(true);
    setTimeout(() => setElSaved(false), 2000);
  };
  const [input, setInput] = useState(apiKey);
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);

  const detectedProvider = PROVIDERS.find(p => input.startsWith(p.prefix));

  const handleSave = () => {
    setApiKey(input.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-8 flex flex-col gap-6 page-enter">
      <div className="flex items-center gap-3">
        <button onClick={() => setScreen("home")} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-xl font-bold">Settings</h2>
      </div>

      {/* API Key */}
      <div className="glass p-5 flex flex-col gap-4">
        <div>
          <p className="font-semibold mb-0.5">API Key</p>
          <p className="text-sm text-muted-foreground">
            Your key is stored only in your browser. We never see it.
          </p>
        </div>

        <div className="relative">
          <input
            type={show ? "text" : "password"}
            value={input}
            onChange={e => { setInput(e.target.value); setSaved(false); }}
            placeholder="Paste your API key here"
            className="w-full px-4 py-2.5 pr-10 rounded-lg bg-muted/50 border border-border text-sm placeholder-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            onClick={() => setShow(s => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {detectedProvider && (
          <p className="text-xs text-success">✓ Detected: {detectedProvider.name}</p>
        )}

        <button
          onClick={handleSave}
          disabled={!input.trim()}
          className={cn(
            "w-full py-2.5 rounded-lg text-sm font-medium transition-all",
            saved ? "bg-success/20 text-success" : "bg-primary text-primary-foreground hover:bg-primary/90",
            !input.trim() && "opacity-50 cursor-not-allowed",
          )}
        >
          {saved ? "✓ Saved" : "Save Key"}
        </button>
      </div>

      {/* ElevenLabs (optional) */}
      <div className="glass p-5 flex flex-col gap-4">
        <div>
          <p className="font-semibold mb-0.5">Natural voices <span className="text-xs font-normal text-muted-foreground">(optional)</span></p>
          <p className="text-sm text-muted-foreground">
            Add an ElevenLabs key and each persona gets a realistic voice from your ElevenLabs account.
            Leave empty to use your browser&apos;s free voices.
          </p>
        </div>
        <div className="relative">
          <input
            type={elShow ? "text" : "password"}
            value={elInput}
            onChange={e => { setElInput(e.target.value); setElSaved(false); }}
            placeholder="ElevenLabs API key"
            className="w-full px-4 py-2.5 pr-10 rounded-lg bg-muted/50 border border-border text-sm placeholder-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button onClick={() => setElShow(s => !s)} aria-label={elShow ? "Hide key" : "Show key"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            {elShow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex gap-2">
          <button onClick={saveEleven}
            className={cn("flex-1 py-2.5 rounded-lg text-sm font-medium transition-all",
              elSaved ? "bg-success/20 text-success" : "bg-secondary text-secondary-foreground hover:bg-secondary/80")}>
            {elSaved ? "✓ Saved" : elInput.trim() ? "Save voice key" : "Use browser voices"}
          </button>
          <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer"
            className="px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-primary flex items-center gap-1">
            Get key <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Provider links */}
      <div className="glass p-5 flex flex-col gap-3">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Get a free API key</p>
        {PROVIDERS.map(p => (
          <a
            key={p.name}
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between text-sm hover:text-primary transition-colors"
          >
            <span>{p.name}</span>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
          </a>
        ))}
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Groq is free with generous limits — perfect to start.
      </p>
    </div>
  );
}
