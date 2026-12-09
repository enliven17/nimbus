import { useCallback, useEffect, useState } from "react";
import { saveChat, type SavedChat } from "../../lib/history";
import { toast } from "../../lib/toast";
import { native } from "../../native";
import type { Run } from "../../run";

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Keeps the current conversation in the history list and swaps chats in and out of the sheet. */
export function useChats(runs: Run[], running: boolean, bot: string, reset: () => void, load: (runs: Run[]) => void) {
  const [chatId, setChatId] = useState(newId);

  // saved between turns, not on every streamed word
  useEffect(() => {
    if (!running && runs.length) saveChat(chatId, runs, bot || null);
  }, [runs, running, chatId, bot]);

  const fresh = useCallback(() => {
    native.newChat();
    reset();
    setChatId(newId());
  }, [reset]);

  const open = useCallback((chat: SavedChat) => {
    // the AI session can't be restored, so the transcript comes back and the next message starts a new session
    native.newChat();
    load(chat.runs);
    setChatId(chat.id);
    toast("Earlier chat. Your next message starts fresh");
  }, [load]);

  return { chatId, fresh, open };
}
