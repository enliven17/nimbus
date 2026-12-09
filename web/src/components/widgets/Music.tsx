import { m as motion } from "motion/react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";
import { useStill } from "../../lib/lifecycle";
import { formatMs, mediaPosition } from "../../lib/pure";
import { native, type MediaAction } from "../../native";
import { useMedia } from "../../lib/live";
import Art from "./Art";

const press = { scale: 0.86 };
const pressSpring = { type: "spring", stiffness: 600, damping: 22 } as const;

function useTicker(on: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

/** Now playing from any app. */
export default function MusicWidget() {
  const { m, at } = useMedia();
  const paused = useStill();
  const now = useTicker(!!m.playing && !paused);

  // Without access the home screen shows one card that explains it, so nothing here
  if (!m.access || !m.active) return null;

  const pos = mediaPosition(m, at, now);
  const ratio = m.duration ? pos / m.duration : 0;
  const control = (a: MediaAction) => {
    native.haptic();
    native.mediaControl(a);
  };

  return (
    <div className="rounded-[24px] bg-surface/75 p-3">
      <div className="flex items-center gap-3">
        <Art src={m.art} colors={m.colors} size={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{m.title || "Unknown track"}</p>
          <p className="truncate text-[13px] text-ink-soft">{m.artist}</p>
        </div>
        <div className="flex items-center">
          <motion.button whileTap={press} transition={pressSpring} onClick={() => control("previous")} aria-label="Previous" className="grid h-10 w-9 place-items-center">
            <SkipBack className="h-[18px] w-[18px] fill-current" />
          </motion.button>
          <motion.button whileTap={press} transition={pressSpring} onClick={() => control("toggle")} aria-label={m.playing ? "Pause" : "Play"} className="grid h-11 w-11 place-items-center rounded-full bg-ink text-paper">
            {m.playing ? <Pause className="h-[18px] w-[18px] fill-current" /> : <Play className="ml-0.5 h-[18px] w-[18px] fill-current" />}
          </motion.button>
          <motion.button whileTap={press} transition={pressSpring} onClick={() => control("next")} aria-label="Next" className="grid h-10 w-9 place-items-center">
            <SkipForward className="h-[18px] w-[18px] fill-current" />
          </motion.button>
        </div>
      </div>
      {m.duration ? (
        <div className="mt-2.5 flex items-center gap-2 text-[11px] tabular-nums text-ink-faint">
          <span>{formatMs(pos)}</span>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-label="Playback position" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <div className="h-full origin-left rounded-full bg-accent transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${ratio})` }} />
          </div>
          <span>{formatMs(m.duration)}</span>
        </div>
      ) : null}
    </div>
  );
}
