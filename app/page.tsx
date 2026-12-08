"use client";
import { useEffect } from "react";
import { useStore } from "@/store";
import { HomeScreen }      from "@/components/screens/HomeScreen";
import { SessionScreen }   from "@/components/screens/SessionScreen";
import { DebriefScreen }   from "@/components/screens/DebriefScreen";
import { AlterEgoScreen }  from "@/components/screens/AlterEgoScreen";
import { SettingsScreen }  from "@/components/screens/SettingsScreen";
import { ScriptScreen }    from "@/components/screens/ScriptScreen";
import { DashboardScreen } from "@/components/screens/DashboardScreen";

export default function Page() {
  const screen = useStore(s => s.screen);

  useEffect(() => {
    if (screen !== "session") return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [screen]);

  return (
    <main className="min-h-screen bg-background page-enter">
      {screen === "home"        && <HomeScreen />}
      {screen === "settings"    && <SettingsScreen />}
      {screen === "alter-ego"   && <AlterEgoScreen />}
      {screen === "script"      && <ScriptScreen />}
      {screen === "dashboard"   && <DashboardScreen />}
      {(screen === "pre-session" || screen === "session") && <SessionScreen />}
      {screen === "debrief"     && <DebriefScreen />}
    </main>
  );
}
