import { daysBetween } from "./dates.js";
import { deriveInstants, deriveQuarters, pickLatestConcept, recentEnough, type Fact, type QuarterPoint } from "./derive.js";
import { dollarsToYi, formatYiUsd } from "./format.js";
import { fetchBuffer } from "./net.js";
import { COMPANIES, edgarCompanyUrl, filingIndexUrl, type CompanySeries } from "./sec-map.js";

const STANDARD = new Set(["start", "end", "val", "accn", "fy", "fp", "form", "filed", "frame"]);
const CAPEX = ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"];
const OCF = ["NetCashProvidedByUsedInOperatingActivities"];
const REVENUE = ["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet"];
const RPO = ["RevenueRemainingPerformanceObligation"];

export type SecReading = {
  asOf: string;
  numericValue: number;
  periodLabel: string;
  note: string;
  sourceUrl: string;
  extra: Record<string, unknown>;
};

export type SecSeriesResult = {
  indicatorId: string;
  ok: boolean;
  status: string;
  message: string;
  readings: SecReading[];
  sourceName: string;
};

type GaapConcept = { units?: { USD?: unknown[] } };
type CompanyFacts = {
  facts?: { "us-gaap"?: Record<string, GaapConcept> };
};

export async function pullCompany(company: CompanySeries, today: string): Promise<SecSeriesResult[]> {
  const sourceName = `SEC EDGAR XBRL · ${company.entity}`;
  let payload: CompanyFacts;
  let submissionsNote = "";
  try {
    const response = await fetchBuffer(`https://data.sec.gov/api/xbrl/companyfacts/CIK${company.cik}.json`);
    if (response.status !== 200) throw new Error(`companyfacts HTTP ${response.status}`);
    payload = JSON.parse(new TextDecoder().decode(response.body)) as CompanyFacts;
    submissionsNote = await latestFilingNote(company.cik);
  } catch (error) {
    const message = `SEC 没有拉下来：${error instanceof Error ? error.message : "未知错误"}。已有数值保留，本次不新写数字。`;
    return ownedIds(company).map((indicatorId) => ({
      indicatorId,
      ok: false,
      status: "error",
      message,
      readings: [],
      sourceName,
    }));
  }

  const gaap = payload.facts?.["us-gaap"] ?? {};
  const results: SecSeriesResult[] = [];
  const capex = company.capexId ? buildFlow(gaap, CAPEX, company, today, false) : null;
  const ocf = company.fcfId ? buildFlow(gaap, OCF, company, today, true) : null;

  if (company.capexId && capex) results.push(finish(company.capexId, sourceName, capex, "资本开支"));
  if (company.revenueId) results.push(finish(company.revenueId, sourceName, buildFlow(gaap, REVENUE, company, today, true), "收入"));
  if (company.rpoId) results.push(finish(company.rpoId, sourceName, buildRpo(gaap, company, today), "剩余履约义务"));
  if (company.fcfId && capex && ocf) {
    results.push(finish(company.fcfId, sourceName, buildFcf(capex.points, ocf.points, company), "近似自由现金流"));
  }

  for (const result of results) {
    if (result.readings.length === 0 && submissionsNote && !result.message.includes("最近一份")) {
      result.message = `${result.message}${submissionsNote}`;
    }
  }
  const watchMessage = submissionsNote ? `已读取 SEC。${submissionsNote}` : "已读取 SEC。";
  for (const indicatorId of company.watchIds ?? []) {
    const revenue = results.find((item) => item.indicatorId === company.revenueId);
    const extra = revenue && revenue.readings.length > 0 ? `收入序列已写入 ${revenue.readings.length} 期。` : "公司事实里还没有可写入的近期季度收入。";
    results.push({
      indicatorId,
      ok: true,
      status: "ok",
      message: `${watchMessage}${extra}调整后利润和上市状态不会从 XBRL 自动改写。`,
      readings: [],
      sourceName,
    });
  }
  if (company.revenueId && !results.some((item) => item.indicatorId === company.revenueId)) {
    results.push({
      indicatorId: company.revenueId,
      ok: true,
      status: "ok",
      message: `${watchMessage}没有可写入的近期季度收入，沿用已有基线。`,
      readings: [],
      sourceName,
    });
  }
  return results;
}

export function companies(): CompanySeries[] {
  return COMPANIES;
}

function ownedIds(company: CompanySeries): string[] {
  return [company.capexId, company.fcfId, company.rpoId, company.revenueId, ...(company.watchIds ?? [])].filter(
    (id): id is string => Boolean(id),
  );
}

function finish(
  indicatorId: string,
  sourceName: string,
  built: Built,
  label: string,
): SecSeriesResult {
  if (!built.latestOk) {
    return {
      indicatorId,
      ok: true,
      status: "ok",
      message: built.message || `${label}没有近期可读季度，不把旧数写成当前值。`,
      readings: [],
      sourceName,
    };
  }
  return {
    indicatorId,
    ok: true,
    status: "ok",
    message: built.message,
    readings: built.readings,
    sourceName,
  };
}

type FlowPoint = QuarterPoint & { yi: number; concept: string };
type Built = { readings: SecReading[]; message: string; latestOk: boolean; points: FlowPoint[] };

function buildFlow(
  gaap: Record<string, GaapConcept>,
  concepts: string[],
  company: CompanySeries,
  today: string,
  allowNegative: boolean,
): Built {
  const picked = pickLatestConcept(
    concepts.map((name) => ({ name, facts: readFacts(gaap[name]) })),
  );
  if (!picked || picked.facts.length === 0) {
    return { readings: [], message: `没有找到 ${concepts.join(" / ")}。`, latestOk: false, points: [] };
  }
  const derived = deriveQuarters(picked.facts, { allowNegative });
  const points: FlowPoint[] = derived.quarters.map((quarter) => ({
    ...quarter,
    yi: dollarsToYi(quarter.value),
    concept: picked.name,
  }));
  const latest = points.at(-1);
  if (!latest || !recentEnough(latest.end, today, 540)) {
    return {
      readings: [],
      message: `概念 ${picked.name} 的最新截止日是 ${latest?.end ?? "无"}，早于大约 18 个月，本次不写入。`,
      latestOk: false,
      points: [],
    };
  }
  const yoy = yearAgoChange(points);
  const kept = points.filter((point) => point.end >= "2024-01-01").slice(-16);
  const readings = kept.map((point) => ({
    asOf: point.end,
    numericValue: point.yi,
    periodLabel: periodLabel(point.fy, point.fp),
    note: point.derived
      ? `单季由同一起点的累计数相减得到，不是单独披露的单季行。概念 ${point.concept}。`
      : `披露的单季期间。概念 ${point.concept}。`,
    sourceUrl: point.accn ? filingIndexUrl(company.cik, point.accn) : edgarCompanyUrl(company.cik),
    extra: {
      span: "quarter",
      concept: point.concept,
      derived: point.derived,
      ...(yoy.has(point.end) ? { yoy: round1(yoy.get(point.end)!), yoySource: "computed" } : {}),
    },
  }));
  const skipped = derived.skippedNegative ? `有 ${derived.skippedNegative} 个相减结果为负，已丢弃。` : "";
  return {
    readings,
    latestOk: true,
    points,
    message: `写入 ${readings.length} 个季度，最新截至 ${latest.end}，${formatYiUsd(latest.yi)}。概念 ${picked.name}。${skipped}`,
  };
}

function buildRpo(gaap: Record<string, GaapConcept>, company: CompanySeries, today: string): Built {
  const picked = pickLatestConcept(RPO.map((name) => ({ name, facts: readFacts(gaap[name]) })));
  if (!picked) return { readings: [], message: "没有剩余履约义务概念。", latestOk: false, points: [] };
  const instants = deriveInstants(picked.facts).map((point) => ({
    ...point,
    yi: dollarsToYi(point.value),
  }));
  const latest = instants.at(-1);
  if (!latest || !recentEnough(latest.end, today, 540)) {
    return {
      readings: [],
      message: `剩余履约义务最新截止日是 ${latest?.end ?? "无"}，过旧，本次不写入。`,
      latestOk: false,
      points: [],
    };
  }
  const kept = instants.filter((point) => point.end >= "2024-01-01").slice(-16);
  return {
    readings: kept.map((point) => ({
      asOf: point.end,
      numericValue: point.yi,
      periodLabel: `截至 ${point.end}`,
      note: "XBRL 概念 RevenueRemainingPerformanceObligation，时点余额，不是流量。",
      sourceUrl: point.accn ? filingIndexUrl(company.cik, point.accn) : edgarCompanyUrl(company.cik),
      extra: { concept: picked.name },
    })),
    latestOk: true,
    points: [],
    message: `写入 ${kept.length} 个时点，最新截至 ${latest.end}，${formatYiUsd(latest.yi)}。`,
  };
}

function buildFcf(capex: FlowPoint[], ocf: FlowPoint[], company: CompanySeries): Built {
  const ocfByEnd = new Map(ocf.map((point) => [point.end, point]));
  const points = capex
    .filter((point) => ocfByEnd.has(point.end))
    .map((point) => {
      const other = ocfByEnd.get(point.end)!;
      return { capex: point, ocf: other, yi: round2(other.yi - point.yi), end: point.end };
    });
  const latest = points.at(-1);
  if (!latest) return { readings: [], message: "经营现金流和资本开支没有对齐的季度。", latestOk: false, points: [] };
  const kept = points.filter((point) => point.end >= "2024-01-01").slice(-16);
  return {
    readings: kept.map((point) => ({
      asOf: point.end,
      numericValue: point.yi,
      periodLabel: periodLabel(point.capex.fy, point.capex.fp),
      note: `近似自由现金流 = 经营现金流 ${formatYiUsd(point.ocf.yi)} − 资本开支 ${formatYiUsd(point.capex.yi)}。未扣除租赁和其他投资，不是公司自定义口径。`,
      sourceUrl: point.capex.accn ? filingIndexUrl(company.cik, point.capex.accn) : edgarCompanyUrl(company.cik),
      extra: { span: "quarter", ocf: point.ocf.yi, capex: point.capex.yi },
    })),
    latestOk: true,
    points: [],
    message: `写入 ${kept.length} 个季度，最新截至 ${latest.end}，${formatYiUsd(latest.yi)}。`,
  };
}

function yearAgoChange(points: FlowPoint[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const point of points) {
    const match = points.find((other) => {
      const gap = daysBetween(other.end, point.end);
      return gap >= 350 && gap <= 380;
    });
    if (!match || match.yi === 0) continue;
    out.set(point.end, (point.yi / match.yi - 1) * 100);
  }
  return out;
}

function readFacts(concept: { units?: { USD?: unknown[] } } | undefined): Fact[] {
  const rows = concept?.units?.USD ?? [];
  const facts: Fact[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (Object.keys(row).some((key) => !STANDARD.has(key))) continue;
    if (typeof row.val !== "number" || typeof row.end !== "string") continue;
    facts.push({
      start: typeof row.start === "string" ? row.start : undefined,
      end: row.end,
      val: row.val,
      form: typeof row.form === "string" ? row.form : undefined,
      filed: typeof row.filed === "string" ? row.filed : undefined,
      fp: typeof row.fp === "string" ? row.fp : undefined,
      fy: typeof row.fy === "number" ? row.fy : undefined,
      accn: typeof row.accn === "string" ? row.accn : undefined,
    });
  }
  return facts;
}

async function latestFilingNote(cik: string): Promise<string> {
  try {
    const response = await fetchBuffer(`https://data.sec.gov/submissions/CIK${cik}.json`, 30_000);
    if (response.status !== 200) return "";
    const json = JSON.parse(new TextDecoder().decode(response.body)) as {
      filings?: { recent?: { form?: string[]; filingDate?: string[] } };
    };
    const forms = json.filings?.recent?.form ?? [];
    const dates = json.filings?.recent?.filingDate ?? [];
    if (!forms.length) return "";
    return `最近一份文件是 Form ${forms[0]}（${dates[0] ?? "日期不详"}）。`;
  } catch {
    return "";
  }
}

function periodLabel(fy?: number, fp?: string): string {
  const quarter: Record<string, string> = { Q1: "第一季度", Q2: "第二季度", Q3: "第三季度", Q4: "第四季度", FY: "全年" };
  if (fy && fp && quarter[fp]) return `${fy} 财年${quarter[fp]}`;
  return "";
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
