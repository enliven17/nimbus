import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import AgentSheet from "./components/AgentSheet";
import Backdrop from "./components/Backdrop";
import Drawer from "./components/Drawer";
import Home from "./components/Home";
import PromptBar, { type PromptBarHandle } from "./components/PromptBar";
import SettingsSheet from "./components/SettingsSheet";
import Setup from "./components/Setup";
import Splash from "./components/Splash";
import { native, on } from "./native";
import { useApps, useOrb } from "./useOrb";

export default function App() {
  const { state, step, cards, runs, login, running, setLogin, reset } = useOrb();
  const apps = useApps();
  const [splash, setSplash] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState(false);
  const bar = useRef<PromptBarHandle>(null);

  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 900);
    return () => clearTimeout(t);
  }, []);

  // Back closes the top layer; Home closes everything
  const layers = useRef({ sheet, drawer, settings });
  layers.current = { sheet, drawer, settings };
  useEffect(() => {
    const offBack = on("back", () => {
      const l = layers.current;
      if (l.settings) setSettings(false);
      else if (l.drawer) setDrawer(false);
      else if (l.sheet) setSheet(false);
      else bar.current?.blur();
    });
    const offHome = on("home", () => {
      setSettings(false);
      setDrawer(false);
      setSheet(false);
      bar.current?.blur();
    });
    return () => {
      offBack();
      offHome();
    };
  }, []);

  const ask = (text: string) => {
    native.ask(text, false);
    setSheet(true);
  };

  const ready = state.phase === "ready";

  return (
    <div className="relative h-full">
      <Backdrop />
      {ready ? (
        <>
          <Home cards={cards} running={running} onApps={() => setDrawer(true)} onSettings={() => setSettings(true)} onOpenRun={() => setSheet(true)} />
          <AgentSheet open={sheet} runs={runs} onClose={() => setSheet(false)} onNewChat={() => { native.newChat(); reset(); native.haptic(); }} />
          <PromptBar ref={bar} apps={apps} running={running} placeholder={sheet ? "Ask a follow up" : undefined} onSubmit={ask} onStop={() => native.cancel()} />
          <Drawer open={drawer} apps={apps} onClose={() => setDrawer(false)} />
          <SettingsSheet open={settings} onClose={() => setSettings(false)} />
        </>
      ) : (
        <Setup state={state} step={step} login={login} onLogin={setLogin} />
      )}
      <AnimatePresence>{splash && <Splash />}</AnimatePresence>
    </div>
  );
}
