/** The ASCII face as pure functions: which mood the conversation is in, and the glyphs for a frame. */
import type { Face } from "./bots";

export type Mood = "idle" | "thinking" | "talking" | "done" | "error";

/** How long the happy face lingers after a reply finishes. */
export const DONE_MS = 4000;

export function avatarMood(run: { status: string; text: string } | undefined, now: number, doneAt: number): Mood {
  if (!run) return "idle";
  if (run.status === "working") return run.text ? "talking" : "thinking";
  if (run.status === "error") return "error";
  return now - doneAt < DONE_MS ? "done" : "idle";
}

const TALK = [" o ", " O ", " - ", " o "];

export interface Frame {
  mood: Mood;
  blink: boolean;
  /** -1 left, 0 ahead, 1 right. */
  look: number;
  tick: number;
}

export function faceLines(f: Face, { mood, blink, look, tick }: Frame) {
  const eye = mood === "done" ? "^" : mood === "error" ? "x" : blink ? "-" : f.eye;
  const left = f.patch ?? eye;
  const gaze = mood === "thinking" ? 1 : Math.max(-1, Math.min(1, Math.round(look)));
  const eyes = f.glasses
    ? `${f.glasses[0]}${left}${f.glasses[1]}${f.glasses[2]}${f.glasses[0]}${eye}${f.glasses[1]}`
    : `${" ".repeat(1 + gaze)}${left}   ${eye}${" ".repeat(1 - gaze)}`;
  const mouth = mood === "talking" ? TALK[tick % TALK.length] : mood === "done" ? "\\_/" : mood === "error" ? " ~ " : mood === "thinking" ? " . " : f.mouth;
  return {
    top: f.top,
    eyes: `${f.sides[0]}${eyes}${f.sides[1]}`,
    mouth: `${f.sides[0]}  ${mouth}  ${f.sides[1]}`,
    chin: f.chin,
    dots: mood === "thinking" ? ".".repeat((tick % 3) + 1) : "",
  };
}
