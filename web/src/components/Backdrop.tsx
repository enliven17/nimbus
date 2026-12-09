import { lazy, Suspense } from "react";
import { accentPalette, hexToRgb, type Theme } from "../lib/theme";

const AsciiBackground = lazy(() => import("../ascii").then((m) => ({ default: m.AsciiBackground })));

interface Props {
  theme: Theme;
  /** "gradient" or an ASCII creature id. */
  background: string;
  paused: boolean;
}

/** Wallpaper behind every screen: drifting colour blobs, or an ASCII animal loaded on demand. */
export default function Backdrop({ theme, background, paused }: Props) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden" style={{ background: "linear-gradient(180deg,var(--bg-1) 0%,var(--bg-2) 55%,var(--bg-3) 100%)" }}>
      {background === "gradient" ? (
        <Blobs />
      ) : (
        <Suspense fallback={<Blobs />}>
          <AsciiBackground
            creature={background}
            palette={accentPalette(theme)}
            dust={hexToRgb(theme.inkFaint)}
            dark={theme.dark}
            paused={paused}
            anchorY={0.29}
            size={0.21}
            className="absolute inset-0 h-full w-full opacity-60"
          />
        </Suspense>
      )}
    </div>
  );
}

const blob = (color: string) => `radial-gradient(circle, ${color} 0%, transparent 68%)`;

function Blobs() {
  return (
    <>
      <div className="blob -right-32 -top-24 h-[420px] w-[420px] opacity-70" style={{ background: blob("var(--blob-1)") }} />
      <div className="blob -left-36 top-[34%] h-[400px] w-[400px] opacity-60" style={{ background: blob("var(--blob-2)"), animationDuration: "24s", animationDirection: "alternate-reverse" }} />
      <div className="blob -bottom-32 left-[16%] h-[380px] w-[380px] opacity-50" style={{ background: blob("var(--blob-3)"), animationDuration: "28s" }} />
    </>
  );
}
