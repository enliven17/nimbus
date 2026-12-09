import { memo, useEffect, useState } from "react";
import { isDevice, native, type App } from "../native";

/** Whether a package's one-colour glyph loaded; remembered so each icon is probed once per session. */
const monoOk = new Map<string, boolean>();

function useMono(pkg: string, enabled: boolean) {
  const [ok, setOk] = useState(() => monoOk.get(pkg));
  useEffect(() => {
    if (!enabled || !isDevice || monoOk.has(pkg)) return;
    const img = new Image();
    img.onload = () => { monoOk.set(pkg, true); setOk(true); };
    img.onerror = () => { monoOk.set(pkg, false); setOk(false); };
    img.src = monoUrl(pkg);
  }, [pkg, enabled]);
  return ok;
}

const monoUrl = (pkg: string) => native.iconUrl(pkg).replace(/\.png$/, ".mono.png");

/**
 * An app icon. `themed` (the dock and notification cards, when "Themed dock icons" is on) paints the app's Android 13 themed glyph
 * in the theme colour on a tinted tile; apps without one show their normal icon in the same tile shape.
 */
export default memo(function AppIcon({ app, size, themed = false }: { app: App; size: number; themed?: boolean }) {
  const mono = useMono(app.pkg, themed);
  const radius = Math.round(size * 0.3);
  const url = native.iconUrl(app.pkg);

  // only apps that ship a real themed layer get tinted; the rest keep their own colours on purpose
  if (themed && (mono || !url)) {
    const glyph = Math.round(size * 0.62);
    return (
      <span className="grid shrink-0 place-items-center bg-accent/15" style={{ width: size, height: size, borderRadius: radius }}>
        {mono ? (
          <span className="mono-glyph bg-accent-deep" style={{ width: glyph, height: glyph, WebkitMaskImage: `url("${monoUrl(app.pkg)}")`, maskImage: `url("${monoUrl(app.pkg)}")` }} />
        ) : (
          <span className="font-medium text-accent-deep" style={{ fontSize: size * 0.38 }}>{app.label[0]}</span>
        )}
      </span>
    );
  }
  return url ? (
    <img src={url} alt="" width={size} height={size} loading="lazy" draggable={false} style={{ width: size, height: size, borderRadius: radius }} />
  ) : (
    <span className="grid shrink-0 place-items-center bg-surface font-medium text-accent-deep" style={{ width: size, height: size, borderRadius: radius, fontSize: size * 0.38 }}>
      {app.label[0]}
    </span>
  );
});
