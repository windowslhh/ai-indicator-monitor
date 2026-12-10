import type { DatabaseSync } from "node:sqlite";
import { indicatorById, type Indicator } from "./catalog.js";
import { upsertReading } from "./db.js";
import { formatByUnit } from "./format.js";

export type ManualBody = {
  indicatorId?: string;
  asOf?: string;
  numericValue?: number | null;
  textValue?: string;
  low?: number | null;
  high?: number | null;
  year?: number | null;
  status?: string;
  note?: string;
  sourceName?: string;
  sourceUrl?: string;
};

export function saveManual(db: DatabaseSync, body: ManualBody): { ok: true } | { ok: false; error: string } {
  const indicator = indicatorById(body.indicatorId ?? "");
  if (!indicator) return { ok: false, error: "没有这项指标。" };
  if (!indicator.allowManual) return { ok: false, error: "这项由其他指标加总，不能单独录入。" };
  if (!body.asOf || !/^\d{4}-\d{2}-\d{2}$/.test(body.asOf)) return { ok: false, error: "日期要写成 YYYY-MM-DD。" };
  const sourceName = (body.sourceName ?? "").trim();
  if (sourceName.length < 2) return { ok: false, error: "请填写来源名称。" };
  const built = build(indicator, body);
  if ("error" in built) return { ok: false, error: built.error };
  upsertReading(db, {
    indicatorId: indicator.id,
    asOf: body.asOf,
    numericValue: built.numericValue,
    displayValue: built.displayValue,
    note: (body.note ?? "").trim(),
    sourceName,
    sourceUrl: (body.sourceUrl ?? "").trim(),
    method: "manual",
    extra: built.extra,
    periodLabel: "",
  });
  return { ok: true };
}

function build(
  indicator: Indicator,
  body: ManualBody,
): { numericValue: number | null; displayValue: string; extra: Record<string, unknown> } | { error: string } {
  if (indicator.input === "number") {
    if (typeof body.numericValue !== "number" || !Number.isFinite(body.numericValue)) {
      return { error: "请填写数字。" };
    }
    if (indicator.rule === "supply_gap") {
      return {
        numericValue: body.numericValue,
        displayValue: `供给覆盖上沿 ${body.numericValue}%`,
        extra: { coverageHigh: body.numericValue },
      };
    }
    return {
      numericValue: body.numericValue,
      displayValue: formatByUnit(indicator.unit, body.numericValue, indicator.countSuffix ?? ""),
      extra: {},
    };
  }
  if (indicator.input === "range") {
    if (typeof body.low !== "number" || typeof body.high !== "number" || body.high < body.low) {
      return { error: "请填写区间下沿和上沿，上沿不能小于下沿。" };
    }
    return {
      numericValue: null,
      displayValue: `${body.low}–${body.high} 亿美元`,
      extra: { low: body.low, high: body.high },
    };
  }
  if (indicator.input === "year") {
    if (typeof body.year !== "number" || body.year < 2020 || body.year > 2040) {
      return { error: "请填写 2020 到 2040 之间的年份。" };
    }
    return {
      numericValue: null,
      displayValue: `订单积压排到 ${body.year} 年`,
      extra: { throughYear: body.year },
    };
  }
  if (indicator.input === "status") {
    const status = indicator.statuses?.find((item) => item.id === body.status);
    if (!status) return { error: "请选择一档状态。" };
    return { numericValue: null, displayValue: status.label, extra: { status: status.id } };
  }
  const text = (body.textValue ?? "").trim();
  if (!text) return { error: "请填写文字读数。" };
  if (indicator.id === "mem_inventory") {
    if (/^\d+(\.\d+)?$/.test(text)) {
      const days = Number(text);
      return { numericValue: days, displayValue: `${days} 天`, extra: {} };
    }
    if (/不到\s*10/.test(text)) {
      return { numericValue: null, displayValue: text, extra: { bound: "under_10_days" } };
    }
  }
  return { numericValue: null, displayValue: text, extra: {} };
}
