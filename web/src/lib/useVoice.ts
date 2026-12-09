import { useEffect, useRef, useState, type RefObject } from "react";
import { native, on, type VoiceEvent } from "../native";
import { toast } from "./toast";

interface Options {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  /** Element whose `--level` follows the mic, set directly to avoid a render per sample. */
  levelTarget: RefObject<HTMLElement>;
}

export function useVoice({ onPartial, onFinal, levelTarget }: Options) {
  const [available] = useState(() => {
    try {
      return native.canListen();
    } catch {
      return false;
    }
  });
  const [listening, setListening] = useState(false);
  const handlers = useRef({ onPartial, onFinal });
  handlers.current = { onPartial, onFinal };

  useEffect(() => {
    const setLevel = (v: number) => levelTarget.current?.style.setProperty("--level", String(v));
    return on("voice", (e: VoiceEvent) => {
      switch (e.type) {
        case "listening": return setListening(true);
        case "level": return setLevel(e.level);
        case "partial": return handlers.current.onPartial(e.text);
        case "final": return e.text && handlers.current.onFinal(e.text);
        case "error": return toast(e.text);
        case "end":
          setLevel(0);
          return setListening(false);
      }
    });
  }, [levelTarget]);

  const start = () => {
    native.haptic("long");
    setListening(true);
    native.listen(navigator.language || "");
  };

  return { available, listening, start, stop: () => native.stopListening(), cancel: () => native.cancelListening() };
}
