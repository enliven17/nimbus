import { native, type App } from "../native";
import { recordLaunch } from "./apps";
import { toast } from "./toast";

export function launchApp(app: App): boolean {
  let opened = false;
  try {
    opened = native.launch(app.pkg);
  } catch {
    // An app may have been removed or disabled since the list was loaded.
  }
  if (!opened) {
    native.haptic("reject");
    toast(`Could not open ${app.label}`);
    return false;
  }
  native.haptic();
  recordLaunch(app.pkg);
  return true;
}
