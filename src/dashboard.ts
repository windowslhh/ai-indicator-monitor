import type { DatabaseSync } from "node:sqlite";
import { categories, indicators, type Indicator } from "./catalog.js";
import { formatChange } from "./format.js";
import { RULES, judge, summarize, type ReadingView, type Tone } from "./judgments.js";
import { formatZhDate, formatZhDateTime } from "./dates.js";
import { lastRun, latestChecks, readingsFor, reviewAcks, type CheckRow, type ReadingRow } from "./db.js";
import { scheduleLabel } from "./refresh.js";

export function buildDashboard(db: DatabaseSync) {
  const checks = latestChecks(db);
  const acks = reviewAcks(db);
  const cards = indicators.map((indicator) => buildCard(db, indicator, checks.get(indicator.id), acks.get(indicator.id)?.content_hash));
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const card of cards) {
    if (card.rule !== "guide_vs_actual") continue;
    const indicator = indicators.find((item) => item.id === card.id)!;
    card.judgment = judge(indicator.rule, card.reading, card.previousReading, {
      nvda_revenue: byId.get("nvda_revenue")?.reading ?? null,
    });
  }
  for (const card of cards) {
    delete (card as { reading?: unknown }).reading;
    delete (card as { previousReading?: unknown }).previousReading;
  }
  const summary = summarize(
    cards.map((card) => ({
      name: card.short,
      tone: card.judgment.tone,
      stale: card.stale,
      hasReading: card.latest !== null,
    })),
  );
  const counts = {
    positive: cards.filter((card) => card.judgment.tone === "positive").length,
    neutral: cards.filter((card) => card.judgment.tone === "neutral").length,
    negative: cards.filter((card) => card.judgment.tone === "negative").length,
    insufficient: cards.filter((card) => card.judgment.tone === "insufficient").length,
    stale: cards.filter((card) => card.stale).length,
    review: cards.filter((card) => card.needsReview).length,
  };
  return {
    generatedAt: new Date().toISOString(),
    schedule: scheduleLabel(),
    lastRefresh: lastRun(db),
    summary,
    counts,
    categories: categories.map((category) => ({
      ...category,
      indicators: cards.filter((card) => card.categoryId === category.id),
    })),
  };
}

function buildCard(
  db: DatabaseSync,
  indicator: Indicator,
  check: CheckRow | undefined,
  ackHash: string | undefined,
) {
  const series = dedupe(readingsFor(db, indicator.id));
  const latestRow = series[0] ?? null;
  const previousRow = series[1] ?? null;
  const reading = latestRow ? toView(latestRow) : null;
  const previousReading = previousRow ? toView(previousRow) : null;
  const judgment = judge(indicator.rule, reading, previousReading, {});
  const change =
    reading?.numeric !== null && reading?.numeric !== undefined && previousReading?.numeric !== null && previousReading?.numeric !== undefined
      ? formatChange(indicator.unit, reading.numeric, previousReading.numeric, indicator.countSuffix ?? "")
      : null;
  const stale = Boolean(check && check.ok === 0);
  const needsReview = Boolean(
    check && check.status === "changed" && check.content_hash && ackHash !== check.content_hash,
  );
  return {
    id: indicator.id,
    categoryId: indicator.categoryId,
    name: indicator.name,
    short: indicator.short,
    description: indicator.description,
    methodLabel: indicator.methodLabel,
    updateMethod: indicator.updateMethod,
    ruleText: RULES[indicator.rule] ?? "",
    rule: indicator.rule,
    sourceName: latestRow?.source_name || indicator.sourceName,
    sourceUrl: latestRow?.source_url || indicator.sourceUrl,
    allowManual: indicator.allowManual,
    input: indicator.input,
    unit: indicator.unit,
    unitHint: indicator.unitHint,
    countSuffix: indicator.countSuffix ?? "",
    statuses: indicator.statuses ?? [],
    latest: latestRow
      ? {
          display: latestRow.display_value,
          asOf: latestRow.as_of,
          asOfLabel: formatZhDate(latestRow.as_of),
          periodLabel: latestRow.period_label,
          note: latestRow.note,
          method: latestRow.method,
          origin: originLabel(latestRow.method),
        }
      : null,
    previous: previousRow
      ? { display: previousRow.display_value, asOf: previousRow.as_of, asOfLabel: formatZhDate(previousRow.as_of) }
      : null,
    change,
    judgment,
    check: check
      ? {
          checkedAt: check.checked_at,
          checkedAtLabel: formatZhDateTime(check.checked_at),
          ok: check.ok === 1,
          status: check.status,
          message: check.message,
        }
      : null,
    stale,
    needsReview,
    history: [...series].reverse().slice(-24).map((row) => ({
      asOf: row.as_of,
      asOfLabel: formatZhDate(row.as_of),
      display: row.display_value,
      numeric: row.numeric_value,
      note: row.note,
      sourceName: row.source_name,
      sourceUrl: row.source_url,
      origin: originLabel(row.method),
      periodLabel: row.period_label,
    })),
    reading,
    previousReading,
  };
}

function dedupe(rows: ReadingRow[]): ReadingRow[] {
  const rank = (method: string) => (method === "manual" ? 0 : method === "auto" ? 1 : 2);
  const sorted = [...rows].sort((a, b) => {
    if (a.as_of !== b.as_of) return b.as_of.localeCompare(a.as_of);
    return rank(a.method) - rank(b.method);
  });
  const seen = new Set<string>();
  const out: ReadingRow[] = [];
  for (const row of sorted) {
    if (seen.has(row.as_of)) continue;
    seen.add(row.as_of);
    out.push(row);
  }
  return out;
}

function toView(row: ReadingRow): ReadingView {
  let extra: Record<string, unknown> = {};
  try {
    extra = JSON.parse(row.extra_json) as Record<string, unknown>;
  } catch {
    extra = {};
  }
  return {
    asOf: row.as_of,
    numeric: row.numeric_value,
    display: row.display_value,
    note: row.note,
    periodLabel: row.period_label,
    extra,
    method: row.method,
  };
}

function originLabel(method: string): string {
  if (method === "auto") return "自动拉取";
  if (method === "manual") return "人工录入";
  return "简报基线";
}

export type CardTone = Tone;
