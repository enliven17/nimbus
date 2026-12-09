/** Browser mock of agent runs: a streamed Markdown reply, or (prompts with "text"/"message"/"send") a message that waits on a confirm card. */

type Emit = (type: string, payload: unknown) => void;

const REPLY = `## Your morning

Here is what I found on your phone. You have **3 events** today and the *first one* starts at 9:30.

- Standup with the team at 9:30
- Lunch with Melis at \`12:30\`
- Gym at 18:00, see [the class schedule](https://example.com/classes)

| Time | What | Where |
| --- | --- | --- |
| 9:30 | Standup | Online |
| 12:30 | Lunch | Kadikoy |

> Tip: leave by 12:05 to make lunch on time.

\`\`\`kotlin
val alarm = Alarm(hour = 7, minute = 30)
\`\`\`

I also set your alarm for 7:30.`;

let pending: { id: string; resolve: (ok: boolean | null) => void } | null = null;

/** Native's confirmAnswer: settles the card, and native always follows with a "done" event. */
export function answerConfirm(id: string, ok: boolean) {
  if (pending?.id !== id) return;
  pending.resolve(ok);
}

function stream(agent: (e: object, ms: number) => void, text: string, from: number) {
  const parts = text.split(/(?<=\s)/);
  parts.forEach((p, i) => agent({ type: "delta", text: p }, from + i * 45));
  return from + parts.length * 45;
}

export function demoRun(prompt: string, emit: Emit, finish: () => void) {
  const agent = (e: object, ms: number) => setTimeout(() => emit("agent", e), ms);
  agent({ type: "begin", prompt }, 0);
  agent({ type: "start", session: "demo" }, 200);

  if (!/\b(text|message|send)\b/i.test(prompt)) {
    agent({ type: "tool", id: "t1", name: "device_status", input: {} }, 500);
    agent({ type: "tool_done", id: "t1", ok: true }, 1000);
    agent({ type: "tool", id: "t2", name: "set_alarm", input: { hour: 7, minute: 30 } }, 1200);
    agent({ type: "tool_done", id: "t2", ok: true }, 1700);
    const end = stream(agent, REPLY, 1900);
    setTimeout(() => { emit("agent", { type: "done", ok: true, text: "" }); finish(); }, end + 100);
    return;
  }

  agent({ type: "tool", id: "c1", name: "contacts_search", input: { query: "Melis" } }, 500);
  agent({ type: "tool_done", id: "c1", ok: true }, 1000);
  agent({ type: "tool", id: "s1", name: "send_message", input: { app: "whatsapp", to: "Melis", text: "Running 10 min late, see you soon!" } }, 1200);
  setTimeout(() => {
    const id = "ask" + Date.now();
    const settle = (ok: boolean | null) => {
      pending = null;
      clearTimeout(timer);
      emit("confirm", { id, done: true });
      agent({ type: "tool_done", id: "s1", ok: ok === true }, 300);
      const end = stream(agent, ok ? "Sent. Melis now knows you are **10 minutes late**." : ok === false ? "Okay, I did not send it." : "No answer, so I did not send anything.", 500);
      setTimeout(() => { emit("agent", { type: "done", ok: true, text: "" }); finish(); }, end + 100);
    };
    // ?confirmWait=ms shortens the timeout to see the "no answer" state
    const timer = setTimeout(() => settle(null), Number(new URLSearchParams(location.search).get("confirmWait") ?? 120_000));
    pending = { id, resolve: settle };
    emit("confirm", { id, title: "Send this message?", rows: [["To", "Melis"], ["Number", "+90 555 010 2030"], ["App", "WhatsApp"]], text: "Running 10 min late, see you soon!", button: "Send" });
  }, 1600);
}
