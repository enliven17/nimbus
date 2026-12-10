/** Screens that are not needed for the first paint, split into their own chunks. */
import { lazy } from "react";

const load = {
  agent: () => import("./components/AgentSheet"),
  agents: () => import("./components/agents/AgentPanel"),
  settings: () => import("./components/settings/SettingsSheet"),
  setup: () => import("./components/setup/Setup"),
  terminal: () => import("./components/terminal/TerminalSheet"),
};

export const AgentSheet = lazy(load.agent);
export const AgentPanel = lazy(load.agents);
export const SettingsSheet = lazy(load.settings);
export const Setup = lazy(load.setup);
export const TerminalSheet = lazy(load.terminal);

/** Warm the chunks people open first once the launcher is idle, so the first tap is instant. */
export function preload() {
  const run = () => {
    void load.agent();
    void load.settings();
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
