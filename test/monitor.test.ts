import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { alignedSums } from "../src/aggregate.js";
import { parseBtosWorkbook } from "../src/census.js";
import { indicators, seeds } from "../src/catalog.js";
import { openDb, syncSeeds } from "../src/db.js";
import { buildDashboard } from "../src/dashboard.js";
import { deriveQuarters, pickLatestConcept, type Fact } from "../src/derive.js";
import { formatYiUsd } from "../src/format.js";
import { RULES, judge, type ReadingView } from "../src/judgments.js";
import { saveManual } from "../src/manual.js";
import { pageFingerprint } from "../src/pages.js";
import { embedJson, renderStaticHtml } from "../src/static-page.js";
import { secIndicatorIds } from "../src/sec-map.js";

function fact(partial: Partial<Fact> & Pick<Fact, "end" | "val">): Fact {
  return { form: "10-Q", filed: "2026-10-29", ...partial };
}

function reading(partial: Partial<ReadingView> & Pick<ReadingView, "display">): ReadingView {
  return {
    asOf: "2026-09-30",
    numeric: null,
    note: "",
    periodLabel: "",
    extra: {},
    method: "seed",
    ...partial,
  };
}

test("single quarters are kept and year-to-date values are split", () => {
  const facts: Fact[] = [
    fact({ start: "2026-01-01", end: "2026-03-31", val: 100, fp: "Q1" }),
    fact({ start: "2026-01-01", end: "2026-06-30", val: 250, fp: "Q2" }),
    fact({ start: "2026-01-01", end: "2026-09-30", val: 400, fp: "Q3" }),
    fact({ start: "2026-01-01", end: "2026-12-31", val: 500, fp: "FY", form: "10-K" }),
  ];
  const { quarters } = deriveQuarters(facts);
  assert.deepEqual(
    quarters.map((quarter) => [quarter.end, quarter.value, quarter.derived]),
    [
      ["2026-03-31", 100, false],
      ["2026-06-30", 150, true],
      ["2026-09-30", 150, true],
      ["2026-12-31", 100, true],
    ],
  );
});

test("a missing quarter is not filled by subtracting across two quarters", () => {
  const facts: Fact[] = [
    fact({ start: "2026-01-01", end: "2026-03-31", val: 100 }),
    fact({ start: "2026-01-01", end: "2026-09-30", val: 400 }),
  ];
  const { quarters } = deriveQuarters(facts);
  assert.deepEqual(quarters.map((quarter) => quarter.end), ["2026-03-31"]);
});

test("negative derived capex is dropped", () => {
  const facts: Fact[] = [
    fact({ start: "2026-01-01", end: "2026-03-31", val: 100 }),
    fact({ start: "2026-01-01", end: "2026-06-30", val: 40 }),
  ];
  const { quarters, skippedNegative } = deriveQuarters(facts);
  assert.equal(skippedNegative, 1);
  assert.equal(quarters.length, 1);
});

test("the concept with the newer period wins", () => {
  const picked = pickLatestConcept([
    { name: "old", facts: [fact({ end: "2017-03-31", start: "2017-01-01", val: 1 })] },
    { name: "new", facts: [fact({ end: "2026-09-30", start: "2026-07-01", val: 5 })] },
  ]);
  assert.equal(picked?.name, "new");
});

test("five companies align across a 45-day window", () => {
  const series = ["googl", "amzn", "msft", "meta", "orcl"].map((key, index) => [
    { key, end: index === 4 ? "2026-05-31" : "2026-06-30", value: 10, label: key },
    { key, end: index === 4 ? "2026-08-31" : "2026-09-30", value: 20 + index, label: key },
  ]);
  const sums = alignedSums(series);
  assert.equal(sums.length, 2);
  assert.equal(sums[1]?.end, "2026-09-30");
  assert.equal(sums[1]?.parts.length, 5);
  assert.equal(sums[1]?.value, 20 + 21 + 22 + 23 + 24);
});

test("money formats stay in 亿 until one trillion", () => {
  assert.equal(formatYiUsd(8000), "8,000 亿美元");
  assert.equal(formatYiUsd(11840), "1.184 万亿美元");
  assert.equal(formatYiUsd(-183), "-183 亿美元");
  assert.equal(formatYiUsd(40.81), "40.81 亿美元");
});

test("capex flat quarter is the negative signal", () => {
  const latest = reading({ display: "100", numeric: 100 });
  const previous = reading({ display: "100", numeric: 99, asOf: "2026-06-30" });
  const judged = judge("capex_qoq", latest, previous);
  assert.equal(judged.tone, "negative");
  assert.equal(judged.trend, "无变化");
  const rising = judge("capex_qoq", latest, reading({ display: "80", numeric: 80, asOf: "2026-06-30" }));
  assert.equal(rising.tone, "positive");
});

test("free cash flow turns neutral when the deficit narrows but stays negative", () => {
  const judged = judge(
    "fcf_sign",
    reading({ display: "-50 亿美元", numeric: -50 }),
    reading({ display: "-80 亿美元", numeric: -80, asOf: "2026-06-30" }),
  );
  assert.equal(judged.tone, "neutral");
  assert.equal(judged.trend, "改善");
  const worse = judge(
    "fcf_sign",
    reading({ display: "-90 亿美元", numeric: -90 }),
    reading({ display: "-50 亿美元", numeric: -50, asOf: "2026-06-30" }),
  );
  assert.equal(worse.tone, "negative");
});

test("unequal Anthropic periods are not converted into a growth rate", () => {
  const judged = judge(
    "unequal_revenue",
    reading({ display: "332.42 亿美元", numeric: 332.42, periodLabel: "2026 年前 9 个月", extra: { span: "9m" } }),
    reading({ display: "45.85 亿美元", numeric: 45.85, asOf: "2025-12-31", periodLabel: "2025 年全年", extra: { span: "fy" } }),
  );
  assert.equal(judged.tone, "positive");
  assert.equal(judged.trend, "无法比较");
  assert.match(judged.explanation, /不是同比增速/);
});

test("guidance is compared with the disclosed band, not a guessed midpoint", () => {
  const judged = judge(
    "guide_vs_actual",
    reading({ display: "1,300 亿美元", numeric: 1300, extra: { tolerance: 0.03 } }),
    null,
    { nvda_revenue: reading({ display: "1,158 亿美元", numeric: 1158, asOf: "2026-10-25" }) },
  );
  assert.equal(judged.tone, "positive");
  assert.match(judged.explanation, /1,261/);
});

test("catalog, rules, seeds and SEC series stay in sync", () => {
  const ids = new Set(indicators.map((item) => item.id));
  assert.equal(ids.size, indicators.length);
  for (const item of indicators) assert.ok(RULES[item.rule], item.id);
  for (const seed of seeds) assert.ok(ids.has(seed.indicatorId), seed.indicatorId);
  const secIds = new Set(secIndicatorIds());
  for (const item of indicators) {
    if (item.updateMethod === "sec") assert.ok(secIds.has(item.id), item.id);
  }
  assert.equal(new Set(indicators.map((item) => item.categoryId)).size, 10);
});

test("seeded dashboard shows every brief baseline and does not invent capex", () => {
  const db = openDb(fs.mkdtempSync(path.join(os.tmpdir(), "aimon-")));
  syncSeeds(db);
  const dashboard = buildDashboard(db);
  const cards = dashboard.categories.flatMap((category) => category.indicators);
  assert.equal(cards.length, indicators.length);
  const byId = new Map(cards.map((card) => [card.id, card]));
  assert.equal(byId.get("mckinsey_ebit")?.judgment.trend, "无变化");
  assert.equal(byId.get("canaries_gap")?.judgment.tone, "negative");
  assert.equal(byId.get("metr_doubling")?.judgment.tone, "positive");
  assert.equal(byId.get("ant_adj_op")?.judgment.tone, "positive");
  assert.equal(byId.get("btos_ai")?.latest?.display, "24.2%");
  assert.equal(byId.get("capex_googl")?.latest, null);
  assert.equal(byId.get("mem_inventory")?.latest?.display, "不到 10 天");
  assert.match(dashboard.summary, /不是买卖建议/);
});

test("manual entry rejects a blank source and keeps the number the person typed", () => {
  const db = openDb(fs.mkdtempSync(path.join(os.tmpdir(), "aimon-")));
  syncSeeds(db);
  const rejected = saveManual(db, { indicatorId: "moratorium_states", asOf: "2026-12-10", numericValue: 7, sourceName: "" });
  assert.equal(rejected.ok, false);
  const saved = saveManual(db, {
    indicatorId: "moratorium_states",
    asOf: "2026-12-10",
    numericValue: 7,
    sourceName: "人工核对",
    sourceUrl: "https://example.com/states",
    note: "新增加一个州",
  });
  assert.equal(saved.ok, true);
  const card = buildDashboard(db).categories.flatMap((category) => category.indicators).find((item) => item.id === "moratorium_states");
  assert.equal(card?.latest?.display, "7 个州");
  assert.equal(card?.judgment.tone, "negative");
  assert.equal(card?.latest?.origin, "人工录入");
});

test("the official BTOS workbook yields the brief's 24.2% and a later reading", () => {
  const points = parseBtosWorkbook(fs.readFileSync(new URL("./fixtures/National.xlsx", import.meta.url)));
  const oct = points.find((point) => point.asOf === "2026-10-18");
  const latest = points.at(-1);
  assert.equal(oct?.value, 24.2);
  assert.equal(latest?.asOf, "2026-11-15");
  assert.equal(latest?.value, 24.6);
  assert.match(latest?.question ?? "", /Artificial Intelligence/);
});

test("a brand new database still exports the brief baselines", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aimon-empty-"));
  const db = openDb(dir);
  syncSeeds(db);
  const dashboard = buildDashboard(db);
  const html = renderStaticHtml(
    { ...dashboard, static: true, snapshotAt: "2026-12-11T00:00:00.000Z" },
    "body{}",
    "/* renderer */",
  );
  const cards = dashboard.categories.flatMap((category) => category.indicators);
  assert.equal(cards.length, indicators.length);
  assert.equal(cards.find((card) => card.id === "btos_ai")?.latest?.display, "24.2%");
  assert.equal(cards.find((card) => card.id === "capex_googl")?.latest, null);
  assert.match(html, /24\.2%/);
  assert.match(html, /不是买卖建议/);
  db.close();
});

test("the static page embeds the dashboard and does not request the server", () => {
  const html = renderStaticHtml(
    {
      static: true,
      snapshotAt: "2026-12-10T03:15:00.000Z",
      summary: "测试摘要，不是买卖建议。",
      counts: { positive: 1, neutral: 0, negative: 0, insufficient: 0, stale: 0, review: 0 },
      categories: [
        {
          id: "capex",
          name: "资本开支",
          watchFor: "指引是否下调",
          indicators: [{ id: "capex_googl", name: "Alphabet 单季资本开支</script>" }],
        },
      ],
    },
    "body{color:#1c1915}",
    "/* renderer */",
  );
  assert.match(html, /window\.__DASHBOARD_SNAPSHOT__/);
  assert.match(html, /不是买卖建议/);
  assert.doesNotMatch(html, /fonts\.googleapis\.com/);
  assert.doesNotMatch(html, /<link /);
  assert.doesNotMatch(html, /<\/script><script>/);
  assert.match(html, /\\u003c\/script\\u003e/);
  assert.equal(embedJson({ a: "a</script>" }).includes("</script>"), false);
});

test("page fingerprints ignore markup and stay stable", () => {
  const a = pageFingerprint("<html><style>x</style><p>六个州</p></html>");
  const b = pageFingerprint("<div><p>六个州</p></div>");
  assert.equal(a.hash, b.hash);
  assert.ok(a.length > 0);
});
