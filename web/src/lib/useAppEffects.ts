import { useEffect, useState } from "react";
import { native, on } from "../native";
import { setCovered } from "./lifecycle";

/** Mic analysis for "Move with music" runs only while it can actually be seen. */
export function useMusicReactive(want: boolean) {
  useEffect(() => {
    if (!want) return;
    native.audioStart();
    return () => native.audioStop();
  }, [want]);
}

/** A number that changes each time home comes back into view (resume, or a layer closing), to vary the headline. */
export function useHomeSeed(covered: boolean) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  useEffect(() => {
    setCovered(covered);
    if (!covered) setSeed((s) => s + 1);
  }, [covered]);
  useEffect(() => on("resume", () => setSeed((s) => s + 1)), []);
  return seed;
}
