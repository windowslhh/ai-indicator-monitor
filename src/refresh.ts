import type { DatabaseSync } from "node:sqlite";
import { alignedSums } from "./aggregate.js";
import { btosUrl, parseBtosWorkbook } from "./census.js";
import { indicatorById, indicators } from "./catalog.js";
import { insertCheck, lastRun, readingsFor, replaceAuto, startRun, finishRun, type ReadingInput } from "./db.js";
import { formatYiUsd } from "./format.js";
import { fetchBuffer, fetchText, sleep } from "./net.js";
import { pageFingerprint } from "./pages.js";
import { companies, pullCompany } from "./sec.js";
import { CAPEX_SUM_IDS, FCF_SUM_IDS } from "./sec-map.js";

export type RefreshReport = {
  ok: boolean;
  summary: string;
  secOk: number;
  secFail: number;
  censusOk: boolean;
  pageChanged: number;
  pageFailed: number;
};

let inFlight: Promise<RefreshReport> | null = null;

export function runRefresh(db: DatabaseSync): Promise<RefreshReport> {
  if (inFlight) return inFlight;
  inFlight = refresh(db).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export function refreshInFlight(): boolean {
  return inFlight !== null;
}

async function refresh(db: DatabaseSync): Promise<RefreshReport> {
  const runId = startRun(db);
  const today = new Date().toISOString().slice(0, 10);
  let secOk = 0;
  let secFail = 0;
  let censusOk = false;
  let pageChanged = 0;
  let pageFailed = 0;
  try {
    for (const company of companies()) {
      const results = await pullCompany(company, today);
      for (const result of results) {
        if (result.ok) secOk += 1;
        else secFail += 1;
        if (result.ok && result.readings.length > 0) {
          replaceAuto(
            db,
            result.indicatorId,
            result.sourceName,
            result.readings.map((reading) => ({
              indicatorId: result.indicatorId,
              asOf: reading.asOf,
              periodLabel: reading.periodLabel,
              numericValue: reading.numericValue,
              displayValue: formatYiUsd(reading.numericValue),
              note: reading.note,
              sourceName: result.sourceName,
              sourceUrl: reading.sourceUrl,
              method: "auto" as const,
              extra: reading.extra,
            })),
          );
        }
        insertCheck(db, {
          indicatorId: result.indicatorId,
          ok: result.ok,
          status: result.status,
          message: result.message,
        });
        console.log(`[sec] ${result.indicatorId} ${result.ok ? "ok" : "fail"} ${result.message}`);
      }
      await sleep(200);
    }
    try {
      await refreshCensus(db);
      censusOk = true;
    } catch (error) {
      censusOk = false;
      const message = `人口普查局 BTOS 没有拉下来：${error instanceof Error ? error.message : "未知错误"}。已有数值保留。`;
      insertCheck(db, { indicatorId: "btos_ai", ok: false, status: "error", message });
      console.log(`[census] fail ${message}`);
    }
    const pages = await refreshPages(db);
    pageChanged = pages.changed;
    pageFailed = pages.failed;
    refreshDerived(db, "capex_big5", [...CAPEX_SUM_IDS], "资本开支");
    refreshDerived(db, "fcf_big5", [...FCF_SUM_IDS], "近似自由现金流");
    const ok = secFail === 0 && censusOk;
    const summary = `SEC 序列 ${secOk} 项成功、${secFail} 项失败；人口普查局 ${censusOk ? "成功" : "失败"}；来源页面 ${pageChanged} 项有变化、${pageFailed} 项没读到正文。`;
    finishRun(db, runId, ok, summary);
    console.log(`[refresh] ${summary}`);
    return { ok, summary, secOk, secFail, censusOk, pageChanged, pageFailed };
  } catch (error) {
    const summary = `刷新中断：${error instanceof Error ? error.message : "未知错误"}`;
    finishRun(db, runId, false, summary);
    return { ok: false, summary, secOk, secFail, censusOk, pageChanged, pageFailed };
  }
}

async function refreshCensus(db: DatabaseSync): Promise<void> {
  const response = await fetchBuffer(btosUrl());
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  const points = parseBtosWorkbook(response.body);
  if (points.length < 2) throw new Error("解析后的有效双周少于 2 期");
  const sourceName = "美国人口普查局 BTOS";
  const rows: ReadingInput[] = points.map((point) => ({
    indicatorId: "btos_ai",
    asOf: point.asOf,
    periodLabel: point.refStart ? `参考期 ${point.refStart} 至 ${point.asOf}` : `参考期截至 ${point.asOf}`,
    numericValue: point.value,
    displayValue: `${point.value}%`,
    note: `周期 ${point.periodId}，全国估计，回答 Yes。官方问题是过去两周是否在任一业务职能中使用 AI；下载文件里的措辞现为 Super Intelligence，并注明 formerly Artificial Intelligence。`,
    sourceName,
    sourceUrl: btosUrl(),
    method: "auto",
    extra: { periodId: point.periodId },
  }));
  replaceAuto(db, "btos_ai", sourceName, rows);
  const latest = points.at(-1)!;
  insertCheck(db, {
    indicatorId: "btos_ai",
    ok: true,
    status: "ok",
    message: `写入 ${points.length} 个双周，最新参考期截至 ${latest.asOf}，${latest.value}%。`,
  });
  console.log(`[census] ${points.length} points, latest ${latest.asOf} ${latest.value}%`);
}

async function refreshPages(db: DatabaseSync): Promise<{ changed: number; failed: number }> {
  const groups = new Map<string, string[]>();
  for (const indicator of indicators) {
    if (indicator.updateMethod !== "page" || !indicator.pageUrl) continue;
    const url = indicator.pageUrl;
    const list = groups.get(url) ?? [];
    list.push(indicator.id);
    groups.set(url, list);
  }
  const entries = [...groups.entries()];
  let changed = 0;
  let failed = 0;
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < entries.length) {
      const index = cursor;
      cursor += 1;
      const [url, ids] = entries[index]!;
      try {
        const response = await fetchText(url);
        if (response.status >= 400) throw new Error(`HTTP ${response.status}`);
        const finger = pageFingerprint(response.text);
        if (finger.length < 200) throw new Error(`正文只有 ${finger.length} 个字符，可能被拦截或依赖脚本`);
        for (const id of ids) {
          const previous = lastHash(db, id);
          const status = !previous ? "ok" : previous === finger.hash ? "unchanged" : "changed";
          const message =
            status === "changed"
              ? "来源页面和上次记录的正文不一样。数值没有改，需要人工确认后再录入。"
              : status === "unchanged"
                ? "来源页面正文无变化，数值保持不变。"
                : "已记录页面指纹。这是第一次成功读到正文，数值仍是已有读数。";
          insertCheck(db, { indicatorId: id, ok: true, status, message, contentHash: finger.hash });
          if (status === "changed") changed += 1;
        }
      } catch (error) {
        failed += ids.length;
        const message = `页面没读到：${error instanceof Error ? error.message : "未知错误"}。数值仍是上次核实的读数。`;
        for (const id of ids) insertCheck(db, { indicatorId: id, ok: false, status: "error", message });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, entries.length) }, () => worker()));
  return { changed, failed };
}

function lastHash(db: DatabaseSync, indicatorId: string): string | null {
  const row = db
    .prepare(
      `SELECT content_hash FROM checks WHERE indicator_id = ? AND content_hash IS NOT NULL ORDER BY id DESC LIMIT 1`,
    )
    .get(indicatorId) as { content_hash: string } | undefined;
  return row?.content_hash ?? null;
}

function refreshDerived(db: DatabaseSync, indicatorId: string, componentIds: string[], label: string): void {
  const failed = componentIds.filter((id) => {
    const row = db
      .prepare(`SELECT ok FROM checks WHERE indicator_id = ? ORDER BY id DESC LIMIT 1`)
      .get(id) as { ok: number } | undefined;
    return !row || row.ok === 0;
  });
  if (failed.length) {
    const names = failed.map((id) => indicatorById(id)?.short ?? id).join("、");
    insertCheck(db, {
      indicatorId,
      ok: false,
      status: "error",
      message: `${names} 本次没有拉到，${label}合计不重算。`,
    });
    return;
  }
  const series = componentIds.map((id) => {
    const indicator = indicatorById(id);
    return dedupedAuto(db, id).map((row) => ({
      key: id,
      end: row.as_of,
      value: row.numeric_value ?? 0,
      label: `${indicator?.short ?? id} ${row.as_of} ${formatYiUsd(row.numeric_value ?? 0)}`,
    }));
  });
  if (series.some((points) => points.length === 0)) {
    insertCheck(db, {
      indicatorId,
      ok: true,
      status: "ok",
      message: `五家的${label}还没有齐，合计先空着。`,
    });
    return;
  }
  const sums = alignedSums(series);
  if (sums.length === 0) {
    insertCheck(db, {
      indicatorId,
      ok: true,
      status: "ok",
      message: "五家都有数字，但没有一组截止日相差在 45 天以内，所以不加总。",
    });
    return;
  }
  const sourceName = "SEC EDGAR XBRL 加总";
  const rows: ReadingInput[] = sums.map((sum) => ({
    indicatorId,
    asOf: sum.end,
    periodLabel: `五家截止日不晚于 ${sum.end}`,
    numericValue: Math.round(sum.value * 100) / 100,
    displayValue: formatYiUsd(sum.value),
    note: `${sum.parts.map((part) => part.label).join("；")}。只加总截止日相差不超过 45 天的季度。`,
    sourceName,
    sourceUrl: "https://www.sec.gov/edgar/search/",
    method: "auto",
    extra: { parts: sum.parts.map((part) => ({ key: part.key, end: part.end, value: part.value })) },
  }));
  replaceAuto(db, indicatorId, sourceName, rows);
  const latest = sums.at(-1)!;
  insertCheck(db, {
    indicatorId,
    ok: true,
    status: "ok",
    message: `写入 ${sums.length} 个合计季度，最新截至 ${latest.end}，${formatYiUsd(latest.value)}。`,
  });
}

function dedupedAuto(db: DatabaseSync, indicatorId: string): { as_of: string; numeric_value: number | null }[] {
  const rows = readingsFor(db, indicatorId).filter((row) => row.method === "auto" && row.numeric_value !== null);
  const byDate = new Map<string, { as_of: string; numeric_value: number | null }>();
  for (const row of rows) byDate.set(row.as_of, { as_of: row.as_of, numeric_value: row.numeric_value });
  return [...byDate.values()].sort((a, b) => a.as_of.localeCompare(b.as_of));
}

export function scheduleLabel(): string {
  const expr = process.env.REFRESH_CRON || "30 7 * * *";
  const tz = process.env.REFRESH_TZ || "Asia/Shanghai";
  if (expr === "30 7 * * *" && tz === "Asia/Shanghai") return "每天 07:30（北京时间）";
  return `${expr}（${tz}）`;
}

export { lastRun };
