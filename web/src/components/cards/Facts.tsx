import type { Fact } from "../../native";

/** Label and value rows, used by several card kinds. */
export default function Facts({ facts, max = 3 }: { facts: Fact[]; max?: number }) {
  if (!facts.length) return null;
  return (
    <dl className="space-y-0.5 text-[12px]">
      {facts.slice(0, max).map((f) => (
        <div key={f.label} className="flex justify-between gap-2">
          <dt className="truncate text-ink-faint">{f.label}</dt>
          <dd className="truncate font-medium">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
