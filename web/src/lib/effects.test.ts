import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `useEffect(() => call(), deps)` returns call()'s result to React as the cleanup; anything but a function
 * crashes on unmount ("n is not a function"). Only `on(...)` subscriptions, which return their unsubscribe, may do that.
 */
const EXPRESSION_EFFECT = /use(?:Layout)?Effect\(\s*\(\)\s*=>(?!\s*\{)(?!\s*on\()/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("effects", () => {
  it("knows the bad pattern from the safe ones", () => {
    expect(EXPRESSION_EFFECT.test("useEffect(() => kick.current(), [live]);")).toBe(true);
    expect(EXPRESSION_EFFECT.test("useLayoutEffect(() => setLimit(0), []);")).toBe(true);
    expect(EXPRESSION_EFFECT.test("useEffect(() => {")).toBe(false);
    expect(EXPRESSION_EFFECT.test('useEffect(() => on("resume", fn), []);')).toBe(false);
  });

  it("never return a non-function from an expression-bodied effect", () => {
    const root = join(__dirname, "..");
    const bad = sources(root).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .map((line, i) => (EXPRESSION_EFFECT.test(line) ? `${file.slice(root.length + 1)}:${i + 1}: ${line.trim()}` : ""))
        .filter(Boolean),
    );
    expect(bad).toEqual([]);
  });
});
