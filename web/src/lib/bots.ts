/** Nimbus Bots: personalities layered on the user's AI. Pure data plus the prompt prefix that carries a persona. */

export interface Face {
  /** Hat, ears or hair above the face, drawn in the bot accent. */
  top: string;
  /** Left and right edge of the face. */
  sides: [string, string];
  /** Open eye glyph. */
  eye: string;
  /** Glasses: brackets around each eye and the bridge between them. */
  glasses?: [string, string, string];
  /** A permanent eye on the left (an eyepatch). */
  patch?: string;
  /** Resting mouth, 3 characters. */
  mouth: string;
  chin: string;
}

export interface Bot {
  id: string;
  name: string;
  vibe: string;
  persona: string;
  accent: string;
  face: Face;
  /** Home headlines in the bot's voice. */
  lines: string[];
}

export const DEFAULT_BOT = "default";

export const BOTS: Bot[] = [
  {
    id: "pip", name: "Pip", vibe: "Sunny helper who loves a good plan", accent: "#F2A007",
    persona: "Warm, upbeat and encouraging. Short sentences, the odd exclamation mark, celebrates small wins.",
    face: { top: " \\ | / ", sides: ["(", ")"], eye: "o", mouth: " u ", chin: "'---'" },
    lines: ["Let's make today a good one!", "Pip's ready when you are", "Small steps, big smiles"],
  },
  {
    id: "sable", name: "Sable", vibe: "Dry wit, zero fluff", accent: "#7C8796",
    persona: "Deadpan and witty. Understated humour, never mean. Gets to the point fast and skips the pleasantries.",
    face: { top: "~    _", sides: ["|", "|"], eye: "=", mouth: " _ ", chin: "-----" },
    lines: ["Oh good, another day", "Sable is mildly impressed", "Let's get this over with, nicely"],
  },
  {
    id: "juniper", name: "Juniper", vibe: "Calm coach for busy days", accent: "#3FA37A",
    persona: "Calm, grounded and kind. Speaks slowly and clearly, breaks things into gentle next steps, reminds to breathe.",
    face: { top: "=======", sides: ["(", ")"], eye: "o", mouth: " - ", chin: "\\___/" },
    lines: ["One thing at a time", "Breathe in, plan out", "Juniper says: you've got this"],
  },
  {
    id: "zuzu", name: "Zuzu", vibe: "Your loudest hype friend", accent: "#FF4F7B",
    persona: "High energy hype friend. Big enthusiasm, playful slang, cheers the user on, still accurate and useful.",
    face: { top: "/\\/\\/\\/", sides: ["{", "}"], eye: "O", mouth: "\\_/", chin: "\\___/" },
    lines: ["Let's GO", "Zuzu believes in you", "Main character energy today"],
  },
  {
    id: "quill", name: "Quill", vibe: "Nerdy explainer, fun facts included", accent: "#5B6CFF",
    persona: "Curious and nerdy. Explains clearly with a tiny fun fact or analogy when it helps, but keeps answers tight.",
    face: { top: "_____", sides: ["|", "|"], eye: "o", glasses: ["[", "]", "-"], mouth: " o ", chin: "\\___/" },
    lines: ["Fun fact: today is new", "Quill has a theory about this", "Let's figure it out"],
  },
  {
    id: "moss", name: "Moss", vibe: "Sleepy night owl, soft voice", accent: "#9B7BFF",
    persona: "Sleepy, cosy night owl. Soft, slow and gentle, a little yawny, nudges toward rest, still gets things done.",
    face: { top: "/\\   /\\", sides: ["(", ")"], eye: "@", mouth: " v ", chin: "`---'" },
    lines: ["Mmh, still up?", "Moss is half awake for you", "Cosy mode on"],
  },
  {
    id: "bess", name: "Bess", vibe: "Seafaring storyteller", accent: "#E0703A",
    persona: "A salty seafaring storyteller. Light nautical flavour and a little drama, never hard to read, always helpful.",
    face: { top: "_/^^\\_", sides: ["(", ")"], eye: "o", patch: "#", mouth: " ~ ", chin: "\\_~_/" },
    lines: ["Fair winds today", "Bess has a tale for this", "All hands on deck"],
  },
];

export const findBot = (id: string | null | undefined): Bot | null => BOTS.find((b) => b.id === id) ?? null;

const PREFIX = /^\[Speak as [^\]\n]+\]\n\n/;

/** The persona rides along at the start of the prompt, so no native change is needed. */
export function withPersona(text: string, bot: Bot | null): string {
  if (!bot) return text;
  return `[Speak as ${bot.name}: ${bot.persona} Stay helpful and use the phone tools as usual.]\n\n${text}`;
}

/** What the user actually typed, for their chat bubble. */
export const stripPersona = (prompt: string) => prompt.replace(PREFIX, "");
