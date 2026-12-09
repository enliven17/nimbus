import { useEffect, useRef, useState } from "react";
import { avatarMood, DONE_MS, type Mood } from "../../lib/avatar";
import type { Run } from "../../run";

/** The face's mood for the latest run; the happy "done" face fades back to idle after a moment. */
export function useMood(run: Run | undefined): Mood {
  const doneAt = useRef(0);
  const last = useRef(run?.status);
  const [, rerender] = useState(0);
  if (run?.status === "done" && last.current === "working") doneAt.current = Date.now();
  last.current = run?.status;
  const mood = avatarMood(run, Date.now(), doneAt.current);
  useEffect(() => {
    if (mood !== "done") return;
    const id = setTimeout(() => rerender((n) => n + 1), DONE_MS);
    return () => clearTimeout(id);
  }, [mood]);
  return mood;
}
