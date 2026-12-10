import { Hand } from "lucide-react";
import { dismissPhoneControlRequest, usePhoneControl, usePhoneControlNeeded } from "../../lib/live";
import { native } from "../../native";
import { APP_NAME } from "../../brand";

/** Asks for phone control, so the agent can tap and type in other apps. Comes back when the agent needs it. */
export default function ControlCard() {
  const on = usePhoneControl();
  const needed = usePhoneControlNeeded();
  if (on || !needed) return null;
  return (
    <div className="rounded-[22px] bg-surface/75 p-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/15"><Hand className="h-[18px] w-[18px] text-accent-deep" /></span>
        <p className="text-[14px] leading-snug">{`Let ${APP_NAME} tap and type for you, like sending a WhatsApp. It only acts when you ask.`}</p>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button onClick={dismissPhoneControlRequest} className="h-12 rounded-full px-4 text-[13px] text-ink-soft">Not now</button>
        <button onClick={() => { native.haptic("confirm"); native.openPhoneControl(); }} className="h-12 rounded-full bg-ink px-4 text-[13px] font-medium text-paper">Open settings</button>
      </div>
    </div>
  );
}
