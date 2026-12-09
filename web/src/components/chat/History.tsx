import { MessageSquare, Trash2 } from "lucide-react";
import { useState } from "react";
import { chatDate, deleteChat, loadChats, type SavedChat } from "../../lib/history";
import { findBot } from "../../lib/bots";
import { native } from "../../native";

/** Past chats, newest first, each with its title and when it happened. */
export default function History({ current, onOpen }: { current: string; onOpen: (chat: SavedChat) => void }) {
  const [chats, setChats] = useState(loadChats);
  const now = Date.now();

  if (!chats.length) return <p className="mt-16 text-center text-[15px] text-ink-soft">No past chats yet.</p>;

  return (
    <ul className="mx-auto max-w-[720px] py-2">
      {chats.map((c) => (
        <li key={c.id} className="flex items-center">
          <button onClick={() => { native.haptic(); onOpen(c); }}
            className={`flex min-w-0 flex-1 items-center gap-3 rounded-[18px] px-3 py-3 text-left active:bg-ink/5 ${c.id === current ? "bg-ink/[0.04]" : ""}`}>
            <MessageSquare className="h-4 w-4 shrink-0 text-ink-faint" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px]">{c.title}</span>
              <span className="block text-[12px] text-ink-faint">
                {chatDate(c.at, now)}{c.bot ? ` with ${findBot(c.bot)?.name ?? "a bot"}` : ""}
              </span>
            </span>
          </button>
          <button onClick={() => { native.haptic(); deleteChat(c.id); setChats(loadChats()); }} aria-label={`Delete ${c.title}`}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-faint active:bg-ink/5">
            <Trash2 className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
