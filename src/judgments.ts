import { formatYiUsd, trimNum } from "./format.js";

export type Tone = "positive" | "neutral" | "negative" | "insufficient";
export type Trend = "改善" | "恶化" | "无变化" | "无法比较";

export type Judgment = {
  tone: Tone;
  label: "偏积极" | "中性" | "偏消极" | "数据不足";
  trend: Trend;
  explanation: string;
};

export type ReadingView = {
  asOf: string;
  numeric: number | null;
  display: string;
  note: string;
  periodLabel: string;
  extra: Record<string, unknown>;
  method: string;
};

const LABEL = {
  positive: "偏积极",
  neutral: "中性",
  negative: "偏消极",
  insufficient: "数据不足",
} as const;

export const RULES: Record<string, string> = {
  capex_qoq:
    "与上一季相比：环比上升超过 2% 记偏积极（开支仍在扩张）；变化落在 ±2% 以内记偏消极（出现接近持平的季度，趋势记无变化）；环比下降超过 2% 记偏消极。只有一个季度时不做方向判断。不外推全年，也不把机构预测写进这个序列。",
  guidance_level:
    "这是预测或指引的水平值。没有更早的录入时记中性，不把单一预测当成上调或下调。与上一次相比，下降超过 3% 记偏消极，上升超过 3% 记偏积极，其余记中性。",
  cloud_growth:
    "优先看来源披露或本站用相邻披露值算出的同比增速：不低于 30% 记偏积极，10% 至 30% 记中性，低于 10% 记偏消极。若上一期也有同比，且这次比上次低 10 个百分点及以上，从偏积极降为中性；低 20 个百分点及以上记偏消极。只有金额、没有增速时记数据不足。",
  rpo_stock:
    "与上一期金额相比：上升超过 2% 记偏积极，变化在 ±2% 以内记中性，下降超过 2% 记偏消极。只有一期时记中性，不根据金额大小单独判方向。",
  concentration:
    "看未盈利模型公司在积压订单中的占比。较上期上升 2 个百分点及以上记偏消极，下降 2 个百分点及以上记偏积极，其余记中性。没有上期时，占比达到 30% 记偏消极，低于 30% 记中性。",
  fcf_sign:
    "看近似自由现金流何时由负转正。仍为负且缺口扩大，或由正转负，记偏消极；仍为负但收窄超过 3% 记中性（方向改善，但还没转正）；仍为负且变化不到 3% 记偏消极、趋势无变化；由负转正或持续为正记偏积极。只有一期时只判断符号，趋势记无法比较。口径是经营活动现金流减购建长期资产的现金支出，不是公司自定义的自由现金流。",
  spread:
    "读数是一段时间内的利差变动，正数表示走阔。走阔超过 10 个基点记偏消极，收窄超过 10 个基点记偏积极，其间记中性。没有更早读数时，走阔本身记为恶化。",
  chip_demand:
    "看来源披露或由 XBRL 算出的同比，以及与上一季的环比。同比不低于 40% 且环比没有下降超过 2%，记偏积极；同比低于 10% 或环比下降超过 5% 记偏消极；只有环比且环比上升超过 5% 记偏积极；其余有数字时记中性。",
  guide_vs_actual:
    "把收入指引和 NVIDIA 最近一个已披露季度的实际收入比较，并与上一次录入的指引比较。计入来源给出的上下浮动后，区间下沿仍不低于最近实际收入，且指引没有比上一次低超过 2%，记偏积极。新指引低于上一次超过 2%，或区间下沿低于最近实际收入，记偏消极。缺少实际收入时记数据不足。",
  disclosed_qoq:
    "使用来源披露的环比，或在两期都是可比金额时自行相减。环比上升超过 2% 记偏积极，下降超过 2% 记偏消极，其余记中性。",
  moratorium:
    "没有上期时：5 个州及以上记偏消极，1 至 4 个记中性，0 个记偏积极。之后数量增加记偏消极，减少到 0 记偏积极，减少但仍大于 0 记中性，不变记中性。",
  power_gap:
    "缺口大于 0 表示电力供给仍追不上测算需求。没有上期时，缺口大于 0 记偏消极，等于 0 记偏积极。之后缺口扩大记偏消极，收窄但仍大于 0 记中性，收到 0 或以下记偏积极。",
  turbine:
    "读交付积压排到的年份。没有上期时，排到 2029 年或更晚记偏消极，早于 2028 年记偏积极，其余记中性。之后年份后移记偏消极，提前记偏积极，不变记中性。",
  ebit_share:
    "与上一次调查相比，占比上升 2 个百分点及以上记偏积极，下降 2 个百分点及以上记偏消极，其余记中性。若来源明确写与上年持平、而本站没有单独的上年日期，趋势记无变化，不另造一个上年数字。",
  usage_pp:
    "与上一期相比，上升 1 个百分点及以上记偏积极，下降 1 个百分点及以上记偏消极，其间记中性。只有一期时记中性。",
  employment_gap:
    "差距扩大对年轻就业更不利。两期都有数字时，差距上升 1 个百分点及以上记偏消极，下降 1 个百分点及以上记偏积极，其余记中性。只有一期时，若来源写明差距在扩大，记偏消极，并说明这是来源的描述，不是本站减出来的。",
  doubling:
    "翻倍周期短于 6 个月记偏积极，6 至 12 个月记中性，长于 12 个月记偏消极。若较上次延长超过 1 个月，趋势记恶化；缩短超过 1 个月记改善；否则记无变化。水平判断仍按上面的月份门槛。",
  cost_decline:
    "每季度成本降幅不低于 30% 记偏积极，10% 至 30% 记中性，低于 10% 记偏消极。较上次降幅扩大超过 5 个百分点记改善，缩小超过 5 个百分点记恶化。",
  ipo_status:
    "已定价上市记偏积极；推迟或撤回记偏消极；尚未定价记中性。这是事件状态，不是对股价的判断。",
  financing_status:
    "本轮融资完成或已提交上市申请记偏积极；融资困难或 IPO 推迟记偏消极；没有新的公开进展记中性。媒体转述不视为公司正式披露。",
  adj_profit:
    "只比较期间长度相同的调整后经营利润。由负转正或继续改善记偏积极；由正转负或亏损扩大记偏消极；仍为负但收窄记中性。期间口径不同则记中性，不相减。调整后利润不是 GAAP，备注里的 GAAP 差额会写进说明。",
  unequal_revenue:
    "期间长度相同才计算增速：增速不低于 30% 记偏积极，低于 0 记偏消极，其余记中性。9 个月对全年这种不同长度，不计算百分比；若较短期间的收入已经高于较长的上一完整年度，记偏积极，并写明这不是同比。单季对累计数不能相减，记中性。",
  memory_tightness:
    "库存天数低于 20，或来源只给出“不到 10 天”，记偏消极（短缺未缓解）。20 至 40 天记中性，高于 40 天记偏积极。之后天数上升记改善，下降记恶化。",
  supply_gap:
    "供给能满足的需求比例：上沿低于 70%（包括“50%–60%”）记偏消极，70% 至 90% 记中性，高于 90% 记偏积极。不把区间收成一个点估计。",
  range_guide:
    "比较区间上沿。没有上期记中性，不把“维持区间”说成上调或下调。上沿下降超过 3% 记偏消极，上升超过 3% 记偏积极，其余记中性。",
};

export function judge(
  rule: string,
  latest: ReadingView | null,
  previous: ReadingView | null,
  related: Record<string, ReadingView | null> = {},
): Judgment {
  if (!latest) {
    return make(
      "insufficient",
      "无法比较",
      "还没有核实过的读数。自动源失败时会保留上次的数字并标明未更新，不会补一个估计值。",
    );
  }
  switch (rule) {
    case "capex_qoq":
      return capexQoq(latest, previous);
    case "guidance_level":
      return guidanceLevel(latest, previous);
    case "cloud_growth":
      return cloudGrowth(latest, previous);
    case "rpo_stock":
      return rpoStock(latest, previous);
    case "concentration":
      return concentration(latest, previous);
    case "fcf_sign":
      return fcfSign(latest, previous);
    case "spread":
      return spread(latest, previous);
    case "chip_demand":
      return chipDemand(latest, previous);
    case "guide_vs_actual":
      return guideVsActual(latest, previous, related.nvda_revenue ?? null);
    case "disclosed_qoq":
      return disclosedQoq(latest, previous);
    case "moratorium":
      return moratorium(latest, previous);
    case "power_gap":
      return powerGap(latest, previous);
    case "turbine":
      return turbine(latest, previous);
    case "ebit_share":
      return ebitShare(latest, previous);
    case "usage_pp":
      return usagePp(latest, previous);
    case "employment_gap":
      return employmentGap(latest, previous);
    case "doubling":
      return doubling(latest, previous);
    case "cost_decline":
      return costDecline(latest, previous);
    case "ipo_status":
      return statusMap(latest, {
        listed: ["positive", "已定价上市。"],
        delayed: ["negative", "上市推迟。"],
        withdrawn: ["negative", "上市撤回。"],
        pending: ["neutral", "尚未定价。"],
      });
    case "financing_status":
      return statusMap(latest, {
        closed: ["positive", "本轮融资完成。"],
        filed: ["positive", "已提交上市申请。"],
        strained: ["negative", "融资困难或 IPO 推迟。"],
        quiet: ["neutral", "没有新的公开进展。"],
      });
    case "adj_profit":
      return adjProfit(latest, previous);
    case "unequal_revenue":
      return unequalRevenue(latest, previous);
    case "memory_tightness":
      return memoryTightness(latest, previous);
    case "supply_gap":
      return supplyGap(latest);
    case "range_guide":
      return rangeGuide(latest, previous);
    default:
      return make("insufficient", "无法比较", "这项指标没有对应的判断规则。");
  }
}

function make(tone: Tone, trend: Trend, explanation: string): Judgment {
  return { tone, label: LABEL[tone], trend, explanation };
}

function num(reading: ReadingView | null): number | null {
  if (!reading || reading.numeric === null || !Number.isFinite(reading.numeric)) return null;
  return reading.numeric;
}

function extraNum(reading: ReadingView, key: string): number | null {
  const value = reading.extra[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function capexQoq(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null || prior === null) {
    return make("insufficient", "无法比较", "至少需要相邻两个季度的资本开支，才能判断有没有出现环比持平。目前不够。");
  }
  const pct = pctChange(current, prior);
  if (pct === null) return make("insufficient", "无法比较", "上一季为 0，无法计算环比。");
  const shown = `${trimNum(pct, 1)}%`;
  if (pct > 2) {
    return make("positive", "改善", `最新一季较上一季上升 ${shown}，超过 2%，开支仍在扩张。`);
  }
  if (pct < -2) {
    return make("negative", "恶化", `最新一季较上一季下降 ${trimNum(Math.abs(pct), 1)}%，超过 2%。`);
  }
  return make("negative", "无变化", `环比变化 ${shown}，落在 ±2% 以内，属于要盯住的“接近持平”。趋势记无变化，信号记偏消极。`);
}

function guidanceLevel(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有可比的数值。");
  if (prior === null) {
    return make("neutral", "无法比较", `目前只有 ${latest.display} 这一档。规则是等下一次录入：下调超过 3% 才记偏消极，上调超过 3% 才记偏积极。现在不外推。`);
  }
  const pct = pctChange(current, prior);
  if (pct === null) return make("neutral", "无法比较", "上一次为 0，无法比较幅度。");
  if (pct <= -3) return make("negative", "恶化", `较上一次下降 ${trimNum(Math.abs(pct), 1)}%，超过 3%，按指引下调处理。`);
  if (pct >= 3) return make("positive", "改善", `较上一次上升 ${trimNum(pct, 1)}%，超过 3%。`);
  return make("neutral", "无变化", `较上一次变化 ${trimNum(pct, 1)}%，未超过 3%。`);
}

function cloudGrowth(latest: ReadingView, previous: ReadingView | null): Judgment {
  const yoy = extraNum(latest, "yoy");
  if (yoy === null) {
    return make("insufficient", "无法比较", "这一期没有披露同比，本站也不用金额倒推一个增速。");
  }
  let tone: Tone = yoy >= 30 ? "positive" : yoy >= 10 ? "neutral" : "negative";
  let trend: Trend = "无法比较";
  const priorYoy = previous ? extraNum(previous, "yoy") : null;
  if (priorYoy !== null) {
    const delta = yoy - priorYoy;
    trend = delta <= -10 ? "恶化" : delta >= 10 ? "改善" : "无变化";
    if (delta <= -20) tone = "negative";
    else if (delta <= -10 && tone === "positive") tone = "neutral";
  }
  const origin = latest.extra.yoySource === "computed" ? "由相邻披露值计算" : "来源披露";
  const compare =
    priorYoy === null ? "还没有上一期同比，不能判断增速是否放缓。" : `上一期同比为 ${trimNum(priorYoy, 1)}%。`;
  return make(tone, trend, `${origin}的同比为 ${trimNum(yoy, 1)}%。${compare}`);
}

function rpoStock(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有金额。");
  if (prior === null) {
    return make("neutral", "无法比较", `目前只有 ${latest.display}。积压或剩余履约义务要看增减，单一水平不另判方向。`);
  }
  const pct = pctChange(current, prior);
  if (pct === null) return make("neutral", "无法比较", "上一期为 0。");
  if (pct > 2) return make("positive", "改善", `较上一期增加 ${trimNum(pct, 1)}%，超过 2%。`);
  if (pct < -2) return make("negative", "恶化", `较上一期减少 ${trimNum(Math.abs(pct), 1)}%，超过 2%。`);
  return make("neutral", "无变化", `较上一期变化 ${trimNum(pct, 1)}%，在 ±2% 以内。`);
}

function concentration(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有占比。");
  if (prior === null) {
    if (current >= 30) {
      return make("negative", "无法比较", `占比为 ${trimNum(current, 1)}%，达到规则里的 30% 门槛。没有更早读数，不能说它又上升了，只能说明权重已经不低。`);
    }
    return make("neutral", "无法比较", `占比为 ${trimNum(current, 1)}%，低于 30%，且没有上期。`);
  }
  const delta = current - prior;
  if (delta >= 2) return make("negative", "恶化", `占比较上期上升 ${trimNum(delta, 1)} 个百分点。`);
  if (delta <= -2) return make("positive", "改善", `占比较上期下降 ${trimNum(Math.abs(delta), 1)} 个百分点。`);
  return make("neutral", "无变化", `占比变化 ${trimNum(delta, 1)} 个百分点，未超过 2 个。`);
}

function fcfSign(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有现金流数字。");
  if (prior === null) {
    if (current < 0) {
      return make("negative", "无法比较", `最新为 ${latest.display}，仍是负的，还没转到正。没有上期，不判断缺口是在扩大还是收窄。`);
    }
    if (current > 0) return make("positive", "无法比较", `最新为 ${latest.display}，已经是正的。没有上期。`);
    return make("neutral", "无法比较", "最新为 0。");
  }
  const changePct = pctChange(current, prior);
  const small = changePct !== null && Math.abs(changePct) < 3;
  if (prior < 0 && current >= 0) return make("positive", "改善", `由 ${formatYiUsd(prior)} 转为 ${latest.display}。`);
  if (prior >= 0 && current < 0) return make("negative", "恶化", `由 ${formatYiUsd(prior)} 转为 ${latest.display}。`);
  if (current < 0 && small) {
    return make("negative", "无变化", `仍为 ${latest.display}，较上期变化不到 3%，还没有转正。`);
  }
  if (current < 0 && current < prior) {
    return make("negative", "恶化", `仍为负，并且比上期 ${formatYiUsd(prior)} 更负。`);
  }
  if (current < 0 && current > prior) {
    return make("neutral", "改善", `仍为 ${latest.display}，但比上期 ${formatYiUsd(prior)} 少亏一些。还没有转正，所以不记偏积极。`);
  }
  if (current >= 0 && small) return make("positive", "无变化", `仍为正（${latest.display}），变化不到 3%。`);
  if (current >= prior) return make("positive", "改善", `仍为正，最新 ${latest.display}，上期 ${formatYiUsd(prior)}。`);
  return make("neutral", "恶化", `仍为正，但由 ${formatYiUsd(prior)} 降到 ${latest.display}。`);
}

function spread(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  if (current === null) return make("insufficient", "无法比较", "没有利差变动。");
  const tone: Tone = current > 10 ? "negative" : current < -10 ? "positive" : "neutral";
  const prior = num(previous);
  let trend: Trend = current > 10 ? "恶化" : current < -10 ? "改善" : "无变化";
  if (prior !== null) {
    const delta = current - prior;
    trend = delta > 5 ? "恶化" : delta < -5 ? "改善" : "无变化";
  }
  const direction = current > 0 ? "走阔" : current < 0 ? "收窄" : "没有变化";
  return make(tone, trend, `这一读数是 ${latest.display}，表示观察窗口内利差${direction}。正数是走阔。`);
}

function chipDemand(latest: ReadingView, previous: ReadingView | null): Judgment {
  const yoy = extraNum(latest, "yoy");
  const current = num(latest);
  const prior = num(previous);
  const qoq = current !== null && prior !== null ? pctChange(current, prior) : null;
  if (yoy !== null && yoy >= 40 && (qoq === null || qoq > -2)) {
    return make("positive", qoq !== null && qoq < 0 ? "恶化" : "改善", growthSentence(yoy, qoq, latest));
  }
  if ((yoy !== null && yoy < 10) || (qoq !== null && qoq <= -5)) {
    return make("negative", "恶化", growthSentence(yoy, qoq, latest));
  }
  if (yoy === null && qoq !== null && qoq > 5) {
    return make("positive", "改善", growthSentence(yoy, qoq, latest));
  }
  if (yoy !== null || qoq !== null) return make("neutral", "无变化", growthSentence(yoy, qoq, latest));
  return make("insufficient", "无法比较", "没有同比，也没有上一季金额。");
}

function growthSentence(yoy: number | null, qoq: number | null, latest: ReadingView): string {
  const origin = latest.extra.yoySource === "computed" ? "XBRL 同期相减" : "来源披露";
  const yoyText = yoy === null ? "没有同比" : `${origin}的同比为 ${trimNum(yoy, 1)}%`;
  const qoqText = qoq === null ? "没有上一季可算环比" : `与上一季相比 ${qoq > 0 ? "+" : ""}${trimNum(qoq, 1)}%`;
  return `${yoyText}，${qoqText}。`;
}

function guideVsActual(latest: ReadingView, previous: ReadingView | null, actual: ReadingView | null): Judgment {
  const guide = num(latest);
  const realized = num(actual);
  if (guide === null || realized === null) {
    return make("insufficient", "无法比较", "指引或最近一季实际收入还没有数字，不做比较。");
  }
  const tolerance = extraNum(latest, "tolerance") ?? 0;
  const low = guide * (1 - tolerance);
  const prior = num(previous);
  const cut = prior !== null && pctChange(guide, prior) !== null && pctChange(guide, prior)! <= -2;
  const lowText = tolerance > 0 ? `按来源给出的 ±${trimNum(tolerance * 100, 0)}%，区间下沿约为 ${formatYiUsd(low)}。` : "";
  if (cut) {
    return make("negative", "恶化", `新指引 ${latest.display} 比上一次 ${formatYiUsd(prior!)} 低超过 2%。${lowText}`);
  }
  if (low < realized) {
    return make("negative", "恶化", `指引区间下沿 ${formatYiUsd(low)} 低于最近一季实际收入 ${actual!.display}。${lowText}`);
  }
  return make(
    "positive",
    "无法比较",
    `指引 ${latest.display} 的下沿不低于最近一季实际收入 ${actual!.display}，也没有低于上一次指引。${lowText}这只说明披露的需求指引还没有下修。`,
  );
}

function disclosedQoq(latest: ReadingView, previous: ReadingView | null): Judgment {
  const disclosed = extraNum(latest, "qoq");
  const current = num(latest);
  const prior = num(previous);
  const spansOk = !latest.extra.span || !previous?.extra.span || latest.extra.span === previous.extra.span;
  const computed = spansOk && current !== null && prior !== null ? pctChange(current, prior) : null;
  const qoq = computed !== null && previous?.extra.span === latest.extra.span ? computed : disclosed;
  if (qoq === null) return make("insufficient", "无法比较", "没有披露环比，两期金额也不能直接相减。");
  const origin = computed !== null && qoq === computed ? "两期金额相减" : "来源披露";
  if (qoq > 2) return make("positive", "改善", `${origin}的环比为 ${trimNum(qoq, 1)}%，超过 2%。`);
  if (qoq < -2) return make("negative", "恶化", `${origin}的环比为 ${trimNum(qoq, 1)}%。`);
  return make("neutral", "无变化", `${origin}的环比为 ${trimNum(qoq, 1)}%，在 ±2% 以内。`);
}

function moratorium(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有州的数量。");
  if (prior === null) {
    if (current >= 5) return make("negative", "无法比较", `目前是 ${trimNum(current, 0)} 个州。没有上期；规则把 5 个及以上视为多州限制已经出现。`);
    if (current === 0) return make("positive", "无法比较", "目前没有州实施这类暂停。");
    return make("neutral", "无法比较", `目前是 ${trimNum(current, 0)} 个州，低于 5 个的门槛，且没有上期。`);
  }
  if (current > prior) return make("negative", "恶化", `由 ${trimNum(prior, 0)} 个增加到 ${trimNum(current, 0)} 个。`);
  if (current === 0 && prior > 0) return make("positive", "改善", "已降到 0 个州。");
  if (current < prior) return make("neutral", "改善", `由 ${trimNum(prior, 0)} 个减到 ${trimNum(current, 0)} 个，限制还在，但范围小了。`);
  return make("neutral", "无变化", `仍是 ${trimNum(current, 0)} 个州。`);
}

function powerGap(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有缺口数字。");
  if (prior === null) {
    if (current > 0) return make("negative", "无法比较", `测算缺口为 ${latest.display}。大于 0，供给仍短。没有更早的测算可看它是扩大还是收窄。`);
    return make("positive", "无法比较", "测算缺口为 0。");
  }
  if (current > prior) return make("negative", "恶化", `缺口由 ${trimNum(prior, 1)} GW 扩大到 ${latest.display}。`);
  if (current <= 0) return make("positive", "改善", "缺口已到 0 或以下。");
  if (current < prior) return make("neutral", "改善", `缺口由 ${trimNum(prior, 1)} GW 收到 ${latest.display}，但还没有补上。`);
  return make("negative", "无变化", `缺口仍是 ${latest.display}。`);
}

function turbine(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = extraNum(latest, "throughYear");
  const prior = previous ? extraNum(previous, "throughYear") : null;
  if (current === null) return make("insufficient", "无法比较", "没有积压排到的年份。");
  if (prior === null) {
    if (current >= 2029) return make("negative", "无法比较", `来源写积压排到 ${current} 年。按规则，2029 年或更晚记偏消极。`);
    if (current < 2028) return make("positive", "无法比较", `积压排到 ${current} 年，早于 2028 年。`);
    return make("neutral", "无法比较", `积压排到 ${current} 年。`);
  }
  if (current > prior) return make("negative", "恶化", `交付年份由 ${prior} 年移到 ${current} 年。`);
  if (current < prior) return make("positive", "改善", `交付年份由 ${prior} 年提前到 ${current} 年。`);
  return make("neutral", "无变化", `仍排到 ${current} 年。`);
}

function ebitShare(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有占比。");
  if (prior !== null) {
    const delta = current - prior;
    if (delta >= 2) return make("positive", "改善", `占比较上期上升 ${trimNum(delta, 1)} 个百分点。`);
    if (delta <= -2) return make("negative", "恶化", `占比较上期下降 ${trimNum(Math.abs(delta), 1)} 个百分点。`);
    return make("neutral", "无变化", `占比变化 ${trimNum(delta, 1)} 个百分点，未超过 2 个。`);
  }
  if (latest.extra.vsPriorYear === "flat") {
    return make("neutral", "无变化", `最新为 ${latest.display}。来源写明与上年基本持平。本站没有另编一个上年日期和数字。`);
  }
  return make("neutral", "无法比较", `最新为 ${latest.display}。没有上一次调查，不能判断企业利润贡献有没有改善。`);
}

function usagePp(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null || prior === null) {
    return make("neutral", "无法比较", current === null ? "没有使用率。" : `最新为 ${latest.display}。只有一期，不判断升降。`);
  }
  const delta = current - prior;
  if (delta >= 1) return make("positive", "改善", `由 ${trimNum(prior, 1)}% 升到 ${trimNum(current, 1)}%，增加 ${trimNum(delta, 1)} 个百分点。`);
  if (delta <= -1) return make("negative", "恶化", `由 ${trimNum(prior, 1)}% 降到 ${trimNum(current, 1)}%，减少 ${trimNum(Math.abs(delta), 1)} 个百分点。`);
  return make(
    "neutral",
    "无变化",
    `最新 ${trimNum(current, 1)}%，上一期 ${trimNum(prior, 1)}%，变化 ${trimNum(delta, 1)} 个百分点，未超过 1 个。`,
  );
}

function employmentGap(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有差距数字。");
  if (prior !== null) {
    const delta = current - prior;
    if (delta >= 1) return make("negative", "恶化", `差距由 ${trimNum(prior, 1)}% 扩大到 ${trimNum(current, 1)}%。`);
    if (delta <= -1) return make("positive", "改善", `差距由 ${trimNum(prior, 1)}% 收到 ${trimNum(current, 1)}%。`);
    return make("neutral", "无变化", `差距变化 ${trimNum(delta, 1)} 个百分点，未超过 1 个。`);
  }
  if (latest.extra.stated === "widening") {
    return make("negative", "恶化", `最新差距为 ${latest.display}。来源写明差距在扩大；这是论文里的描述，不是本站用两个时点减出来的，也不是因果估计。`);
  }
  if (latest.extra.stated === "narrowing") {
    return make("positive", "改善", `最新差距为 ${latest.display}。来源写明差距在收窄。`);
  }
  return make("neutral", "无法比较", `最新差距为 ${latest.display}。没有上期，来源也没有写方向。`);
}

function doubling(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  if (current === null) return make("insufficient", "无法比较", "没有翻倍周期。");
  const tone: Tone = current < 6 ? "positive" : current <= 12 ? "neutral" : "negative";
  const prior = num(previous);
  let trend: Trend = "无法比较";
  let extra = "";
  if (prior !== null) {
    const delta = current - prior;
    trend = delta > 1 ? "恶化" : delta < -1 ? "改善" : "无变化";
    extra = `较上次 ${trimNum(prior, 1)} 个月变化 ${delta > 0 ? "+" : ""}${trimNum(delta, 1)} 个月。`;
  }
  return make(tone, trend, `最新翻倍周期为 ${latest.display}。短于 6 个月视为能力进步仍快。${extra}`);
}

function costDecline(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  if (current === null) return make("insufficient", "无法比较", "没有降幅。");
  const tone: Tone = current >= 30 ? "positive" : current >= 10 ? "neutral" : "negative";
  const prior = num(previous);
  let trend: Trend = "无法比较";
  let extra = "";
  if (prior !== null) {
    const delta = current - prior;
    trend = delta > 5 ? "改善" : delta < -5 ? "恶化" : "无变化";
    extra = `上一期降幅为 ${trimNum(prior, 1)}%。`;
  }
  return make(tone, trend, `最新每季度降幅为 ${latest.display}。${extra}`);
}

function statusMap(latest: ReadingView, table: Record<string, [Tone, string]>): Judgment {
  const status = typeof latest.extra.status === "string" ? latest.extra.status : "";
  const hit = table[status];
  if (!hit) return make("insufficient", "无法比较", "状态不在规则列出的几档里。");
  const trend: Trend = hit[0] === "positive" ? "改善" : hit[0] === "negative" ? "恶化" : "无变化";
  return make(hit[0], trend, `${hit[1]}${latest.display ? `当前记录：${latest.display}` : ""}`);
}

function adjProfit(latest: ReadingView, previous: ReadingView | null): Judgment {
  const caveat = latest.note.includes("GAAP") ? `口径提醒：${latest.note}` : "调整后经营利润不是 GAAP，差额以该期备注为准。";
  if (previous?.extra.span && latest.extra.span && previous.extra.span !== latest.extra.span) {
    return make("neutral", "无法比较", `最新是${latest.periodLabel || "另一口径"}，上一笔是${previous.periodLabel || "另一口径"}，期间不同，不相减。${caveat}`);
  }
  const current = num(latest);
  const prior = num(previous);
  if (current === null || prior === null) {
    return make("insufficient", "无法比较", `还缺一个同期数字。${caveat}`);
  }
  if (prior < 0 && current > 0) {
    return make("positive", "改善", `调整后经营利润由 ${formatYiUsd(prior)} 转为 ${latest.display}。${caveat}`);
  }
  if (prior > 0 && current < 0) return make("negative", "恶化", `由 ${formatYiUsd(prior)} 转为 ${latest.display}。${caveat}`);
  if (current < 0 && current > prior) return make("neutral", "改善", `仍亏损，但由 ${formatYiUsd(prior)} 收到 ${latest.display}。${caveat}`);
  if (current < prior) return make("negative", "恶化", `由 ${formatYiUsd(prior)} 变到 ${latest.display}。${caveat}`);
  return make("positive", "改善", `由 ${formatYiUsd(prior)} 变到 ${latest.display}。${caveat}`);
}

function unequalRevenue(latest: ReadingView, previous: ReadingView | null): Judgment {
  const current = num(latest);
  const prior = num(previous);
  const span = typeof latest.extra.span === "string" ? latest.extra.span : "";
  const prevSpan = typeof previous?.extra.span === "string" ? previous.extra.span : "";
  if (previous && span && prevSpan && span !== prevSpan) {
    if (span === "9m" && prevSpan === "fy" && current !== null && prior !== null && current > prior) {
      return make(
        "positive",
        "无法比较",
        `最新一期（${latest.periodLabel || "前 9 个月"}）为 ${latest.display}，上一笔（${previous.periodLabel || "全年"}）为 ${previous.display}。较短期间的金额已经高于上一完整年度，记偏积极。期间长度不同，这不是同比增速。`,
      );
    }
    return make("neutral", "无法比较", "最新一期和上一期的期间长度不同，不把它们相除或相减。");
  }
  if (current === null || prior === null) return make("insufficient", "无法比较", "还没有两期可比收入。");
  const pct = pctChange(current, prior);
  if (pct === null) return make("insufficient", "无法比较", "上一期为 0。");
  if (pct >= 30) return make("positive", "改善", `可比期间收入较上一期增加 ${trimNum(pct, 1)}%。`);
  if (pct < 0) return make("negative", "恶化", `可比期间收入较上一期下降 ${trimNum(Math.abs(pct), 1)}%。`);
  return make("neutral", "无变化", `可比期间收入变化 ${trimNum(pct, 1)}%，没有达到 30% 的门槛，也没有下降。`);
}

function memoryTightness(latest: ReadingView, previous: ReadingView | null): Judgment {
  if (latest.extra.bound === "under_10_days") {
    return make("negative", "无法比较", "来源写库存不到 10 天，处于极低水平。本站不把它写成某一个精确天数。短缺还没有缓解。");
  }
  const current = num(latest);
  const prior = num(previous);
  if (current === null) return make("insufficient", "无法比较", "没有库存天数。");
  const tone: Tone = current < 20 ? "negative" : current <= 40 ? "neutral" : "positive";
  let trend: Trend = "无法比较";
  if (prior !== null) trend = current > prior ? "改善" : current < prior ? "恶化" : "无变化";
  return make(tone, trend, `最新库存为 ${trimNum(current, 0)} 天。低于 20 天视为短缺未缓解。`);
}

function supplyGap(latest: ReadingView): Judgment {
  const high = extraNum(latest, "coverageHigh");
  if (high === null) return make("insufficient", "无法比较", "没有供给能覆盖的需求比例。");
  if (high < 70) {
    return make("negative", "无法比较", `来源给出的区间上沿是 ${trimNum(high, 0)}%，低于 70%。本站保留区间，不取中点。`);
  }
  if (high < 90) return make("neutral", "无法比较", `供给覆盖上沿为 ${trimNum(high, 0)}%。`);
  return make("positive", "无法比较", `供给覆盖上沿为 ${trimNum(high, 0)}%，短缺明显缓和。`);
}

function rangeGuide(latest: ReadingView, previous: ReadingView | null): Judgment {
  const high = extraNum(latest, "high");
  const low = extraNum(latest, "low");
  if (high === null) return make("insufficient", "无法比较", "没有区间上沿。");
  const priorHigh = previous ? extraNum(previous, "high") : null;
  const band = low === null ? `${trimNum(high, 0)}` : `${trimNum(low, 0)}–${trimNum(high, 0)} 亿美元`;
  if (priorHigh === null) {
    return make("neutral", "无法比较", `当前区间是 ${band}。没有上一次区间，不把“维持”说成上调或下调。`);
  }
  const pct = pctChange(high, priorHigh);
  if (pct !== null && pct <= -3) return make("negative", "恶化", `区间上沿由 ${trimNum(priorHigh, 0)} 降到 ${trimNum(high, 0)}，超过 3%。`);
  if (pct !== null && pct >= 3) return make("positive", "改善", `区间上沿由 ${trimNum(priorHigh, 0)} 升到 ${trimNum(high, 0)}。`);
  return make("neutral", "无变化", `区间上沿仍在 ${trimNum(high, 0)} 附近。`);
}

export function summarize(items: { name: string; tone: Tone; stale: boolean; hasReading: boolean }[]): string {
  const judged = items.filter((item) => item.hasReading && item.tone !== "insufficient");
  const pos = judged.filter((item) => item.tone === "positive");
  const neu = judged.filter((item) => item.tone === "neutral");
  const neg = judged.filter((item) => item.tone === "negative");
  const stale = items.filter((item) => item.stale).length;
  const missing = items.filter((item) => !item.hasReading).length;
  const names = (list: { name: string }[]) => list.slice(0, 4).map((item) => item.name).join("、");
  const parts = [
    `在 ${judged.length} 项已经有判断的指标里，${pos.length} 项偏积极，${neu.length} 项中性，${neg.length} 项偏消极。`,
  ];
  if (pos.length) parts.push(`偏积极的包括${names(pos)}。`);
  if (neg.length) parts.push(`偏消极的包括${names(neg)}。`);
  if (missing) parts.push(`${missing} 项还没有核实读数，这些位置留空，不用估计值填上。`);
  if (stale) parts.push(`${stale} 项最近一次自动核查没有成功，页面仍显示上次核实的数值，并标成未更新。`);
  parts.push("这些是对照公开读数的监测信号，用来跟踪研究简报里的分歧，不是买卖建议。");
  return parts.join("");
}
