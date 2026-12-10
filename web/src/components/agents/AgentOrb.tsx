import { BOTS, findBot } from "../../lib/bots";

/** An agent's mark: a small orb in its own colour (the avatar id picks the colour), turning while the agent works. */
export default function AgentOrb({ avatar, size = 32, live = false }: { avatar: string; size?: number; live?: boolean }) {
  const c = (findBot(avatar) ?? BOTS[0]).accent;
  return (
    <span aria-hidden className={`agent-orb ${live ? "mini-orb-live" : ""}`}
      style={{ width: size, height: size, ["--o" as string]: c }} />
  );
}
