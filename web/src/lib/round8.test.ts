import { describe, expect, it } from "vitest";
import { describeSchedule, SCHEDULE_PRESETS, TEMPLATES } from "./agents";
import { BOTS } from "./bots";
import { normalizeWidgets } from "./prefs";

describe("agent schedules", () => {
  it("read in plain words", () => {
    expect(describeSchedule("daily 09:00")).toBe("Every day at 9:00");
    expect(describeSchedule("daily 09:00,18:00")).toBe("Every day at 9:00 and 18:00");
    expect(describeSchedule("daily 07:00,12:00,21:30")).toBe("Every day at 7:00, 12:00 and 21:30");
    expect(describeSchedule("weekdays 08:30")).toBe("Weekdays at 8:30");
    expect(describeSchedule("every 3h")).toBe("Every 3 hours");
    expect(describeSchedule("every 1h")).toBe("Every hour");
    expect(describeSchedule("odd thing")).toBe("odd thing");
  });
  it("presets and templates use specs native understands, and real faces", () => {
    const spec = /^(daily|weekdays) \d{2}:\d{2}(,\d{2}:\d{2})*$|^every \d{1,3}h$/;
    [...SCHEDULE_PRESETS, ...TEMPLATES].forEach((p) => expect("spec" in p ? p.spec : p.schedule).toMatch(spec));
    TEMPLATES.forEach((t) => expect(BOTS.some((b) => b.id === t.avatar)).toBe(true));
  });
});

describe("agents widget", () => {
  it("is added to older saves", () => {
    expect(normalizeWidgets([{ id: "music", on: true }]).some((w) => w.id === "agents" && w.on)).toBe(true);
  });
});
