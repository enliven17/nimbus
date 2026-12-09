/** Every home headline and greeting line, plus a pure picker so the same seed gives the same words. */

export interface HeadlineContext {
  hour: number;
  weekend: boolean;
  /** What the person wants to be called, or "". */
  name: string;
  /** Active AI provider id (claude, codex, gemini...), or "". */
  provider: string;
  cards: number;
  running: boolean;
  /** Artist of what is playing right now, or "". */
  artist: string;
  /** Lines in the active bot's voice, if a bot is chosen. */
  botLines?: string[];
  battery: number;
  charging: boolean;
}

type Part = "night" | "morning" | "afternoon" | "evening" | "late";

export function partOfDay(hour: number): Part {
  if (hour < 5) return "late";
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  if (hour < 22) return "evening";
  return "night";
}

const TITLES: Record<Part, string[]> = {
  morning: ["Fresh start", "Slow coffee, quick wins", "The day is wide open", "Easy does it"],
  afternoon: ["Halfway there", "Steady as it goes", "Plenty of day left", "Keep it light"],
  evening: ["Winding down", "Golden hour", "Almost off the clock", "Soft landing"],
  night: ["Quiet hours", "Lights low", "Nothing urgent", "Night mode, mostly"],
  late: ["Still up?", "The world is asleep", "Night owl hours", "Just us now"],
};

const WEEKEND_TITLES = ["Weekend pace", "No alarms today", "Lazy is allowed", "Sunday energy, any day"];

const WORKING = ["On it", "Working through it", "Give me a sec", "Handling that now"];

const MUSIC = (artist: string) => [`${artist} on`, `Good taste: ${artist}`, `Now with ${artist}`, "Sounds good in here"];

const CARDS = (n: number) =>
  n === 1 ? ["One thing waiting", "Just one to look at", "A single thing on deck"] : [`${n} things waiting`, `${n} on your plate`, `${n} pinned for later`];

const CLEAR = ["Nothing pending", "All caught up", "Zero to do", "A clean slate"];

/** Playful lines for the AI in use; shown now and then, never every time. */
const AI_FLAVOUR: Record<string, string[]> = {
  claude: ["Claudemaxxing", "Claude's on it", "Fully Claude-pilled today", "Claude, standing by"],
  codex: ["ChatGPT, warmed up", "GPT mode engaged", "Prompt in, magic out"],
  gemini: ["Gemini's in the room", "Twin brains, one phone", "Geminiing along"],
  copilot: ["Copilot, cleared for takeoff", "Copilot riding shotgun"],
  grok: ["Grok, grokking", "Grok has opinions ready"],
  qwen: ["Qwen, ready when you are"],
  kimi: ["Kimi's listening"],
  opencode: ["Open source, open mind"],
  crush: ["Crushing it, quietly"],
};
const AI_GENERIC = ["Your AI is all ears", "Brains on standby", "Ask me anything, really"];

const GREETING: Record<Part, (n: string) => string[]> = {
  morning: (n) => (n ? [`Morning, ${n}`, `Good morning, ${n}`, `Up and at it, ${n}`] : ["Good morning", "Morning", "Rise and shine"]),
  afternoon: (n) => (n ? [`Afternoon, ${n}`, `Hey ${n}, how's it going`, `Good afternoon, ${n}`] : ["Good afternoon", "Hey there", "Afternoon"]),
  evening: (n) => (n ? [`Evening, ${n}`, `Good evening, ${n}`, `Nice work today, ${n}`] : ["Good evening", "Evening", "Hope the day was kind"]),
  night: (n) => (n ? [`Night, ${n}`, `Late one, ${n}?`, `Take it easy, ${n}`] : ["Good night", "Getting late", "Rest is productive too"]),
  late: (n) => (n ? [`Late one, ${n}?`, `Can't sleep, ${n}?`, `Still here, ${n}`] : ["Late one?", "Can't sleep?", "Still here"]),
};

/** Seeded pick: same seed, same choice; different seeds walk through the list. */
export function pick<T>(list: T[], seed: number, salt = 0): T {
  const i = Math.abs(Math.imul(seed + 1, 2654435761) + salt * 97) % list.length;
  return list[i];
}

function title(c: HeadlineContext, seed: number): string {
  if (c.running) return pick(WORKING, seed, 1);
  if (c.botLines?.length && seed % 4 === 1) return pick(c.botLines, seed, 8);
  // A minority of the time, a nod to the AI in use
  if (c.provider && seed % 5 === 0) return pick(AI_FLAVOUR[c.provider] ?? AI_GENERIC, seed, 2);
  if (c.artist && seed % 3 !== 2) return pick(MUSIC(c.artist), seed, 3);
  if (c.cards > 0 && seed % 4 !== 3) return pick(CARDS(c.cards), seed, 4);
  if (c.weekend && seed % 2 === 0) return pick(WEEKEND_TITLES, seed, 5);
  return pick(c.cards === 0 && seed % 3 === 1 ? CLEAR : TITLES[partOfDay(c.hour)], seed, 6);
}

function line(c: HeadlineContext, seed: number): string {
  if (c.battery > 0 && c.battery <= 15 && !c.charging) return c.name ? `Battery's at ${c.battery}%, ${c.name}. Maybe plug in?` : `Battery's at ${c.battery}%. Maybe plug in?`;
  return pick(GREETING[partOfDay(c.hour)](c.name), seed, 7);
}

export function headline(c: HeadlineContext, seed: number): { title: string; line: string } {
  return { title: title(c, seed), line: line(c, seed) };
}
