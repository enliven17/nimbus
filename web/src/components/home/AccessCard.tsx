import { m } from "motion/react";
import { Bell } from "lucide-react";
import { useNotifications } from "../../lib/live";
import { setPrefs, usePrefs } from "../../lib/prefs";
import { native } from "../../native";

const THREE_DAYS = 3 * 86_400_000;

/** One friendly ask for notification access, which unlocks both notifications and the music player. */
export default function AccessCard() {
  const { access } = useNotifications();
  const { accessCardHiddenUntil } = usePrefs();
  if (access || Date.now() < accessCardHiddenUntil) return null;
  return (
    <m.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-[22px] bg-surface/75 p-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/15"><Bell className="h-[18px] w-[18px] text-accent-deep" /></span>
        <p className="text-[14px] leading-snug">See your notifications and what's playing right here</p>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button onClick={() => setPrefs({ accessCardHiddenUntil: Date.now() + THREE_DAYS })} className="h-9 rounded-full px-4 text-[13px] text-ink-soft">Not now</button>
        <button onClick={() => { native.haptic("confirm"); native.mediaAccess(); }} className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">Allow</button>
      </div>
    </m.div>
  );
}
