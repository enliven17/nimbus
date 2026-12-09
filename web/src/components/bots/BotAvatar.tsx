import { m, useReducedMotion } from "motion/react";
import { memo, useEffect, useRef, useState } from "react";
import { faceLines, type Mood } from "../../lib/avatar";
import type { Bot } from "../../lib/bots";
import { usePaused, usePowerSave } from "../../lib/lifecycle";

interface Props {
  bot: Bot;
  mood?: Mood;
  /** Glyph size in px; the face is about 5 lines tall. */
  size?: number;
  /** Only the avatar in focus animates; others show a still face. */
  live?: boolean;
  className?: string;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** A tiny monospace face: blinks, glances around, follows a nearby finger, talks while text streams. */
function BotAvatar({ bot, mood = "idle", size = 12, live = false, className = "" }: Props) {
  const reduced = useReducedMotion();
  const paused = usePaused();
  const save = usePowerSave();
  const active = live && !paused && !save && !reduced;
  const [blink, setBlink] = useState(false);
  const [look, setLook] = useState(0);
  const [tick, setTick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const following = useRef(0);

  // Blinks and idle glances run on sparse timeouts: a few callbacks a second at most
  useEffect(() => {
    if (!active) return;
    let blinkT = 0;
    let lookT = 0;
    const nextBlink = () => {
      blinkT = window.setTimeout(() => {
        setBlink(true);
        blinkT = window.setTimeout(() => { setBlink(false); nextBlink(); }, 140);
      }, rand(2500, 6000));
    };
    const nextLook = () => {
      lookT = window.setTimeout(() => {
        if (Date.now() > following.current) setLook(Math.round(rand(-1.4, 1.4)));
        nextLook();
      }, rand(2000, 4500));
    };
    nextBlink();
    nextLook();
    return () => { clearTimeout(blinkT); clearTimeout(lookT); setBlink(false); setLook(0); };
  }, [active]);

  // Mouth shapes and thinking dots only cycle while there is something to show
  const busy = mood === "talking" || mood === "thinking";
  useEffect(() => {
    if (!active || !busy) return;
    const id = setInterval(() => setTick((t) => t + 1), mood === "talking" ? 140 : 380);
    return () => clearInterval(id);
  }, [active, busy, mood]);

  // Eyes follow a finger or pointer that comes close
  useEffect(() => {
    if (!active) return;
    const onMove = (e: PointerEvent) => {
      const r = root.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) > 180) return;
      following.current = Date.now() + 1500;
      setLook(Math.abs(dx) < r.width / 4 ? 0 : Math.sign(dx));
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerdown", onMove); };
  }, [active]);

  const f = faceLines(bot.face, { mood, blink, look, tick: active || !busy ? tick : 0 });
  return (
    <m.div ref={root} aria-hidden whileTap={{ y: -4, scale: 1.06 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}
      className={`relative inline-flex select-none flex-col items-center font-mono leading-[1.05] text-ink ${className}`} style={{ fontSize: size }}>
      <span className="whitespace-pre" style={{ color: bot.accent }}>{f.top}</span>
      <span className="whitespace-pre">{f.eyes}</span>
      <span className="whitespace-pre">{f.mouth}</span>
      <span className="whitespace-pre" style={{ color: bot.accent }}>{f.chin}</span>
      <span className="absolute -right-[1.5em] top-0 whitespace-pre" style={{ color: bot.accent }}>{f.dots}</span>
    </m.div>
  );
}

export default memo(BotAvatar);
