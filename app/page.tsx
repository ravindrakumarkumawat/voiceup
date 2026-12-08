"use client";
import { useEffect, useRef } from "react";
import { useStore } from "@/store";
import { xpToLevel } from "@/lib/utils";
import { loadPortraits, syncPortraits, retryPortraits } from "@/lib/portraits";
import { HomeScreen }      from "@/components/screens/HomeScreen";
import { SessionScreen }   from "@/components/screens/SessionScreen";
import { AlterEgoScreen }  from "@/components/screens/AlterEgoScreen";
import { SettingsScreen }  from "@/components/screens/SettingsScreen";
import { ScriptScreen }    from "@/components/screens/ScriptScreen";
import { DashboardScreen } from "@/components/screens/DashboardScreen";

export default function Page() {
  const screen = useStore(s => s.screen);
  const sessionId = useStore(s => s.sessionId);
  const apiKey    = useStore(s => s.apiKey);
  const look      = useStore(s => s.avatarLook);
  const level     = useStore(s => xpToLevel(s.totalXp).index);

  // Anime portraits: load cached ones, then (OpenAI key only) paint any that are missing.
  // Look changes are debounced so browsing hairstyles doesn't paint one image per click.
  const lastKey = useRef<string | null>(null);
  useEffect(() => { loadPortraits(); }, []);
  useEffect(() => {
    const keyChanged = lastKey.current !== null && lastKey.current !== apiKey;
    lastKey.current = apiKey;
    const t = setTimeout(() => (keyChanged ? retryPortraits : syncPortraits)(apiKey, look, level), keyChanged ? 0 : 2500);
    return () => clearTimeout(t);
  }, [apiKey, look, level]);

  return (
    <main className="min-h-screen bg-background page-enter">
      {screen === "home"        && <HomeScreen />}
      {screen === "settings"    && <SettingsScreen />}
      {screen === "alter-ego"   && <AlterEgoScreen />}
      {screen === "script"      && <ScriptScreen />}
      {screen === "dashboard"   && <DashboardScreen />}
      {/* Keyed by session: "Talk again" starts a fresh conversation in place */}
      {screen === "session"     && <SessionScreen key={sessionId ?? "none"} />}
    </main>
  );
}
