import { addDays, daysBetween } from "./dates.js";

export type SeriesPoint = {
  key: string;
  end: string;
  value: number;
  label: string;
};

export type AlignedSum = {
  end: string;
  value: number;
  parts: SeriesPoint[];
};

/** Sum points whose period-end dates fall in a window. Drop a lone newer date and try again. */
export function alignedSums(series: SeriesPoint[][], windowDays = 45, limit = 8): AlignedSum[] {
  const groups = series.map((points) => [...points].sort((a, b) => b.end.localeCompare(a.end)));
  const found: AlignedSum[] = [];
  let guard = 0;
  while (found.length < limit && guard < 50) {
    guard += 1;
    if (groups.some((group) => group.length === 0)) break;
    const maxEnd = groups.map((group) => group[0]!.end).sort().at(-1)!;
    const minAllowed = addDays(maxEnd, -windowDays);
    const chosen: SeriesPoint[] = [];
    let ok = true;
    for (const group of groups) {
      const hit = group.find((point) => point.end <= maxEnd && point.end >= minAllowed);
      if (!hit) {
        ok = false;
        break;
      }
      chosen.push(hit);
    }
    if (!ok) {
      let dropped = false;
      for (const group of groups) {
        if (group[0]?.end === maxEnd) {
          group.shift();
          dropped = true;
        }
      }
      if (!dropped) break;
      continue;
    }
    const end = chosen.map((part) => part.end).sort().at(-1)!;
    const value = chosen.reduce((sum, part) => sum + part.value, 0);
    found.push({ end, value, parts: chosen });
    for (let i = 0; i < groups.length; i++) {
      const cut = chosen[i]!.end;
      groups[i] = groups[i]!.filter((point) => point.end < cut);
    }
  }
  return found.sort((a, b) => a.end.localeCompare(b.end));
}

export function windowSpan(parts: SeriesPoint[]): number {
  const ends = parts.map((part) => part.end).sort();
  return daysBetween(ends[0]!, ends.at(-1)!);
}
