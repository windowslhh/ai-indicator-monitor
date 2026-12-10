import { daysBetween } from "./dates.js";

export type Fact = {
  start?: string;
  end: string;
  val: number;
  form?: string;
  filed?: string;
  fp?: string;
  fy?: number;
  accn?: string;
};

export type QuarterPoint = {
  start: string;
  end: string;
  value: number;
  filed: string;
  fp?: string;
  fy?: number;
  accn?: string;
  derived: boolean;
};

const FORMS = new Set(["10-Q", "10-K", "10-Q/A", "10-K/A", "20-F", "20-F/A"]);

export function pickLatestConcept(
  candidates: { name: string; facts: Fact[] }[],
): { name: string; facts: Fact[] } | null {
  let best: { name: string; facts: Fact[] } | null = null;
  let bestEnd = "";
  for (const candidate of candidates) {
    const ends = candidate.facts
      .filter((fact) => fact.end && (!fact.form || FORMS.has(fact.form)))
      .map((fact) => fact.end)
      .sort();
    const end = ends.at(-1) ?? "";
    if (end > bestEnd) {
      best = candidate;
      bestEnd = end;
    }
  }
  return best;
}

export function deriveQuarters(
  facts: Fact[],
  options?: { allowNegative?: boolean },
): { quarters: QuarterPoint[]; skippedNegative: number } {
  const usable = facts.filter(
    (fact) =>
      fact.start &&
      fact.end &&
      Number.isFinite(fact.val) &&
      (!fact.form || FORMS.has(fact.form)),
  );
  const best = new Map<string, Fact>();
  for (const fact of usable) {
    const key = `${fact.start}|${fact.end}`;
    const prev = best.get(key);
    if (!prev || (fact.filed ?? "") >= (prev.filed ?? "")) best.set(key, fact);
  }

  const quarterly = new Map<string, QuarterPoint>();
  const cumulativeByStart = new Map<string, Fact[]>();
  for (const fact of best.values()) {
    const span = daysBetween(fact.start!, fact.end);
    if (span >= 70 && span <= 120) {
      const point = toPoint(fact, false);
      const prev = quarterly.get(fact.end);
      if (!prev || point.filed >= prev.filed) quarterly.set(fact.end, point);
    } else if (span > 120 && span < 400) {
      const list = cumulativeByStart.get(fact.start!) ?? [];
      list.push(fact);
      cumulativeByStart.set(fact.start!, list);
    }
  }

  let skippedNegative = 0;
  for (const [start, list] of cumulativeByStart) {
    list.sort((a, b) => a.end.localeCompare(b.end));
    for (let i = 0; i < list.length; i++) {
      const current = list[i]!;
      if (quarterly.has(current.end)) continue;
      const earlierCum = i > 0 ? list[i - 1] : undefined;
      let baseValue: number | null = null;
      if (earlierCum) {
        const gap = daysBetween(earlierCum.end, current.end);
        if (gap < 70 || gap > 120) continue;
        baseValue = earlierCum.val;
      } else {
        const sameStart = [...quarterly.values()]
          .filter((point) => !point.derived && point.start === start && point.end < current.end)
          .sort((a, b) => a.end.localeCompare(b.end));
        const last = sameStart.at(-1);
        if (!last) continue;
        const gap = daysBetween(last.end, current.end);
        if (gap < 70 || gap > 120) continue;
        baseValue = last.value;
      }
      if (baseValue === null) continue;
      const value = current.val - baseValue;
      if (!options?.allowNegative && value < 0) {
        skippedNegative += 1;
        continue;
      }
      quarterly.set(current.end, {
        start: "",
        end: current.end,
        value,
        filed: current.filed ?? "",
        fp: current.fp,
        fy: current.fy,
        accn: current.accn,
        derived: true,
      });
    }
  }

  const quarters = [...quarterly.values()].sort((a, b) => a.end.localeCompare(b.end));
  return { quarters, skippedNegative };
}

function toPoint(fact: Fact, derived: boolean): QuarterPoint {
  return {
    start: fact.start ?? "",
    end: fact.end,
    value: fact.val,
    filed: fact.filed ?? "",
    fp: fact.fp,
    fy: fact.fy,
    accn: fact.accn,
    derived,
  };
}

export function deriveInstants(facts: Fact[]): { end: string; value: number; filed: string; accn?: string }[] {
  const best = new Map<string, Fact>();
  for (const fact of facts) {
    if (!fact.end || fact.start || !Number.isFinite(fact.val)) continue;
    if (fact.form && !FORMS.has(fact.form)) continue;
    const prev = best.get(fact.end);
    if (!prev || (fact.filed ?? "") >= (prev.filed ?? "")) best.set(fact.end, fact);
  }
  return [...best.values()]
    .map((fact) => ({
      end: fact.end,
      value: fact.val,
      filed: fact.filed ?? "",
      accn: fact.accn,
    }))
    .sort((a, b) => a.end.localeCompare(b.end));
}

export function recentEnough(end: string, today: string, maxAgeDays: number): boolean {
  return daysBetween(end, today) <= maxAgeDays;
}
