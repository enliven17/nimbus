import { lazy, Suspense, useEffect, useRef, type ComponentType } from "react";
import type { AsciiBackgroundProps } from "../ascii/AsciiBackground";
import { audioLevels } from "../lib/live";
import { accentPalette, hexToRgb, type Theme } from "../lib/theme";
import { on, type AudioLevels } from "../native";

/** `interactive` and `audio` are being added to the ASCII component; typed here so this builds either way. */
type AsciiProps = AsciiBackgroundProps & { interactive?: boolean; audio?: { current: AudioLevels } };
const AsciiBackground = lazy(() =>
  import("../ascii").then((m) => ({ default: m.AsciiBackground as ComponentType<AsciiProps> })),
);

interface Props {
  theme: Theme;
  /** "gradient", "flow" (animated gradient), "solid" or an ASCII creature id. */
  background: string;
  paused: boolean;
  /** Music is playing and the user wants the wallpaper to move with it. */
  reactive: boolean;
}

/** Wallpaper behind every screen: drifting colour blobs, or an ASCII animal loaded on demand. */
export default function Backdrop({ theme, background, paused, reactive }: Props) {
  // just the theme colour: no canvas, no blobs, nothing running
  if (background === "solid") return <div aria-hidden className="pointer-events-none fixed inset-0" style={{ background: "var(--bg-2)" }} />;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden" style={{ background: "linear-gradient(180deg,var(--bg-1) 0%,var(--bg-2) 55%,var(--bg-3) 100%)" }}>
      {background === "gradient" || background === "flow" ? (
        <Blobs reactive={reactive} flow={background === "flow"} paused={paused} />
      ) : (
        <Suspense fallback={<Blobs reactive={false} />}>
          <AsciiBackground
            creature={background}
            palette={accentPalette(theme)}
            dust={hexToRgb(theme.inkFaint)}
            dark={theme.dark}
            paused={paused}
            interactive={!paused}
            audio={reactive ? audioLevels : undefined}
            anchorY={0.17}
            size={0.18}
            className="absolute inset-0 h-full w-full opacity-60"
          />
        </Suspense>
      )}
    </div>
  );
}

// eased falloff (several stops) so the blob edge melts away instead of reading as a disc
const blob = (color: string) =>
  `radial-gradient(circle, ${color} 0%, color-mix(in srgb, ${color} 72%, transparent) 22%, color-mix(in srgb, ${color} 38%, transparent) 42%, color-mix(in srgb, ${color} 12%, transparent) 60%, transparent 74%)`;

/** Each blob sits in a wrapper that swells with one band; the inner blob keeps its slow drift. */
function Blobs({ reactive, flow = false, paused = false }: { reactive: boolean; flow?: boolean; paused?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const apply = (a: AudioLevels) => {
      el.style.setProperty("--bass", String(a.bass));
      el.style.setProperty("--mid", String(a.mid));
      el.style.setProperty("--high", String(a.high));
    };
    if (!reactive) return apply({ bass: 0, mid: 0, high: 0 });
    return on("audio", apply);
  }, [reactive]);

  return (
    <div ref={root} className={`absolute inset-0 ${reactive ? "blobs-live" : ""} ${flow ? "blobs-flow" : ""} ${flow && paused ? "blobs-paused" : ""}`}>
      <div className="blob-react -right-32 -top-24 h-[420px] w-[420px]" style={{ ["--band" as string]: "var(--bass, 0)" }}>
        <div className="blob inset-0 opacity-70" style={{ background: blob("var(--blob-1)") }} />
      </div>
      <div className="blob-react -left-36 top-[34%] h-[400px] w-[400px]" style={{ ["--band" as string]: "var(--mid, 0)" }}>
        <div className="blob inset-0 opacity-60" style={{ background: blob("var(--blob-2)"), animationDuration: "24s", animationDirection: "alternate-reverse" }} />
      </div>
      <div className="blob-react -bottom-32 left-[16%] h-[380px] w-[380px]" style={{ ["--band" as string]: "var(--high, 0)" }}>
        <div className="blob inset-0 opacity-50" style={{ background: blob("var(--blob-3)"), animationDuration: "28s" }} />
      </div>
    </div>
  );
}
