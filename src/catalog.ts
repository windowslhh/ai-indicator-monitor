import { edgarCompanyUrl } from "./sec-map.js";

export type Unit = "yi_usd" | "percent" | "bp" | "count" | "months" | "gw" | "text";
export type UpdateMethod = "sec" | "census" | "derived" | "page";
export type InputKind = "number" | "text" | "range" | "year" | "status";

export type Indicator = {
  id: string;
  categoryId: string;
  sort: number;
  name: string;
  short: string;
  description: string;
  unit: Unit;
  unitHint: string;
  input: InputKind;
  updateMethod: UpdateMethod;
  methodLabel: string;
  sourceName: string;
  sourceUrl: string;
  pageUrl?: string;
  rule: string;
  allowManual: boolean;
  countSuffix?: string;
  statuses?: { id: string; label: string }[];
};

export type Seed = {
  indicatorId: string;
  asOf: string;
  numericValue: number | null;
  displayValue?: string;
  note: string;
  sourceName: string;
  sourceUrl: string;
  periodLabel?: string;
  extra?: Record<string, unknown>;
};

export const categories = [
  { id: "capex", sort: 1, name: "资本开支", watchFor: "指引是否下调；是否出现环比持平的季度" },
  { id: "demand", sort: 2, name: "需求", watchFor: "增速是否持续；积压订单中 AI 实验室的占比变化" },
  { id: "cash", sort: 3, name: "现金流", watchFor: "何时由负转正" },
  { id: "model", sort: 4, name: "模型公司", watchFor: "收入增速、调整后经营利润、融资与上市进度" },
  { id: "credit", sort: 5, name: "信用", watchFor: "利差是否继续扩大，并是否扩散到投资级云厂商" },
  { id: "chips", sort: 6, name: "芯片", watchFor: "需求是否放缓；内存价格何时见顶、库存是否回升" },
  { id: "power", sort: 7, name: "电力与政策", watchFor: "项目延期规模：州级暂停、电力缺口、设备交付" },
  { id: "adoption", sort: 8, name: "落地", watchFor: "企业层面回报是否改善" },
  { id: "jobs", sort: 9, name: "就业", watchFor: "年轻人就业差距是否继续扩大" },
  { id: "tech", sort: 10, name: "技术", watchFor: "能力进步与成本下降是否持续" },
] as const;

const SEC = "自动 · SEC XBRL";
const FCF = "自动 · SEC 现金流减资本开支";
const PAGE = "页面监测 · 改数需人工";
const YI = "金额，单位是亿美元。例如 307 表示 307 亿美元。";

function sec(id: string, cik: string, entity: string): Pick<Indicator, "sourceName" | "sourceUrl" | "updateMethod" | "methodLabel" | "allowManual"> {
  return {
    updateMethod: "sec",
    methodLabel: SEC,
    sourceName: `SEC EDGAR XBRL · ${entity}`,
    sourceUrl: edgarCompanyUrl(cik),
    allowManual: true,
  };
}

export const indicators: Indicator[] = [
  {
    id: "capex_googl", categoryId: "capex", sort: 1, name: "Alphabet 单季资本开支", short: "Alphabet 资本开支",
    description: "购建不动产、厂房和设备的现金支出。若 XBRL 只有年初至今累计数，单季由相邻累计数相减，备注会写明。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", ...sec("capex_googl", "0001652044", "Alphabet"),
  },
  {
    id: "capex_amzn", categoryId: "capex", sort: 2, name: "Amazon 单季资本开支", short: "Amazon 资本开支",
    description: "优先使用最近仍在更新的 XBRL 概念（近年多为 PaymentsToAcquireProductiveAssets）。单季能直接取到就用披露值，否则由累计数相减。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", ...sec("capex_amzn", "0001018724", "Amazon"),
  },
  {
    id: "capex_msft", categoryId: "capex", sort: 3, name: "Microsoft 单季资本开支", short: "Microsoft 资本开支",
    description: "微软财年截至 6 月 30 日，季度截止日与日历季公司不完全相同。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", ...sec("capex_msft", "0000789019", "Microsoft"),
  },
  {
    id: "capex_meta", categoryId: "capex", sort: 4, name: "Meta 单季资本开支", short: "Meta 资本开支",
    description: "购建长期资产的现金支出，来自 Meta 的 10-Q/10-K XBRL。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", ...sec("capex_meta", "0001326801", "Meta"),
  },
  {
    id: "capex_orcl", categoryId: "capex", sort: 5, name: "Oracle 单季资本开支", short: "Oracle 资本开支",
    description: "甲骨文财年截至 5 月 31 日。加总时只和截止日相近的其他公司季度放在一起。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", ...sec("capex_orcl", "0001341439", "Oracle"),
  },
  {
    id: "capex_big5", categoryId: "capex", sort: 6, name: "五大云最近一季资本开支合计", short: "五大云单季资本开支",
    description: "Alphabet、Amazon、Microsoft、Meta、Oracle 各取最近一期，且五家截止日相差不超过 45 天才加总。缺任何一家就不出版本合计。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "capex_qoq", allowManual: false,
    updateMethod: "derived", methodLabel: "自动 · 五家 SEC 数字加总",
    sourceName: "SEC EDGAR XBRL 加总", sourceUrl: "https://www.sec.gov/edgar/search/",
  },
  {
    id: "capex_2026", categoryId: "capex", sort: 7, name: "五大云 2026 年资本开支（市场口径）", short: "2026 年资本开支口径",
    description: "约 8,000 亿美元是研究简报沿用的 2026 年全年市场口径，不是五家公司季报的简单相加，也不是官方合计指引。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Seilern《Buy Now, Expense Later》（引述高盛对 2026 年资本开支的估计）",
    sourceUrl: "https://www.seilernfunds.com/blog/buy-now-expense-later/",
    pageUrl: "https://www.seilernfunds.com/blog/buy-now-expense-later/",
  },
  {
    id: "capex_2027_kcif", categoryId: "capex", sort: 8, name: "2027 年五大云资本开支预测（KCIF）", short: "2027 年 KCIF 预测",
    description: "韩国国际金融中心对 2027 年的点估计，约 1.184 万亿美元。这是机构预测，不是公司指引。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "首尔经济日报转述韩国国际金融中心",
    sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
    pageUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
  },
  {
    id: "capex_2027_high", categoryId: "capex", sort: 9, name: "2027 年资本开支预测上沿（Mugalli）", short: "2027 年预测上沿",
    description: "研究简报引述的独立研究者估计，约 1.52 万亿美元。简报没有给出单独链接，页面监测暂时对着 KCIF 那篇相关报道，数字变更仍要人工录入。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "研究简报（2026-12-10）引述 Nicholas Mugalli",
    sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
    pageUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
  },
  {
    id: "capex_2028_ms", categoryId: "capex", sort: 10, name: "2028 年资本开支预测（摩根士丹利）", short: "2028 年大摩预测",
    description: "摩根士丹利估计相关资本开支 2028 年约 1.8 万亿美元，较其 2027 年 1.7 万亿的预测增速约 6%。1.7 万亿是另一年的预测，不记成这个指标的上一期。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "摩根士丹利 2027 年全球投资展望",
    sourceUrl: "https://www.morganstanley.com/insights/articles/stock-market-investment-outlook-2027",
    pageUrl: "https://www.morganstanley.com/insights/articles/stock-market-investment-outlook-2027",
  },
  {
    id: "gcp_revenue", categoryId: "demand", sort: 1, name: "Google Cloud 季度收入", short: "Google Cloud 收入",
    description: "云业务收入，不是 Alphabet 集团总收入。XBRL 公司事实里没有单独的 Google Cloud 行，所以金额用来源新闻稿，增速写在备注和判断里。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "cloud_growth", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Alphabet 2026 年第三季度业绩附件",
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/1652044/000165204426000080/googexhibit991q32026.htm",
    pageUrl: "https://www.sec.gov/Archives/edgar/data/1652044/000165204426000080/googexhibit991q32026.htm",
  },
  {
    id: "aws_revenue", categoryId: "demand", sort: 2, name: "AWS 季度收入", short: "AWS 收入",
    description: "亚马逊云业务收入。公司事实接口里的分部收入不可靠，本项用来源新闻稿，刷新时只检查页面有没有变。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "cloud_growth", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Amazon 2026 年第三季度业绩新闻稿",
    sourceUrl: "https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/default.aspx",
    pageUrl: "https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/default.aspx",
  },
  {
    id: "azure_yoy", categoryId: "demand", sort: 3, name: "Azure 同比增速", short: "Azure 增速",
    description: "简报只给出增速，没有当季金额。这里的数字是同比百分比，不是收入。",
    unit: "percent", unitHint: "同比增速，单位是百分点。例如 48 表示同比增长 48%。", input: "number", rule: "cloud_growth", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "微软 FY27 第一季度投资者指标",
    sourceUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics",
    pageUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics",
  },
  {
    id: "gcp_backlog", categoryId: "demand", sort: 4, name: "Google Cloud 积压订单", short: "Google Cloud 积压",
    description: "电话会口径的云业务积压。与下面的 XBRL 剩余履约义务不是同一行，两套数字都保留。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Alphabet 2026 年第三季度电话会文字稿（Motley Fool）",
    sourceUrl: "https://www.fool.com/earnings/call-transcripts/2026/10/29/alphabet-googl-q3-2026-earnings-call-transcript/",
    pageUrl: "https://www.fool.com/earnings/call-transcripts/2026/10/29/alphabet-googl-q3-2026-earnings-call-transcript/",
  },
  {
    id: "aws_backlog", categoryId: "demand", sort: 5, name: "AWS 积压订单", short: "AWS 积压",
    description: "电话会披露、由 MarketWatch 转述的云业务积压。公司事实里的剩余履约义务停在较早年份，所以不拿那组旧数充当本期。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "MarketWatch 对 Amazon 电话会的报道",
    sourceUrl: "https://www.marketwatch.com/livecoverage/amazon-earnings-stock-results-amzn-q3/card/amazon-s-cloud-backlog-balloons-to-578-billion-xMrJvfgzlcYLHCXs4Csf",
    pageUrl: "https://www.marketwatch.com/livecoverage/amazon-earnings-stock-results-amzn-q3/card/amazon-s-cloud-backlog-balloons-to-578-billion-xMrJvfgzlcYLHCXs4Csf",
  },
  {
    id: "msft_rpo_official", categoryId: "demand", sort: 6, name: "微软商业剩余履约义务", short: "微软商业 RPO",
    description: "投资者指标页上的商业 RPO。XBRL 的公司整体剩余履约义务另列，两者可能相差几十亿美元。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "微软 FY27 第一季度投资者指标",
    sourceUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics",
    pageUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics",
  },
  {
    id: "rpo_googl", categoryId: "demand", sort: 7, name: "Alphabet 剩余履约义务（XBRL）", short: "Alphabet XBRL RPO",
    description: "SEC 公司事实中的 RevenueRemainingPerformanceObligation，是公司整体口径。简报里的云积压是 5,610 亿美元，不要把两项看成同一个数。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", ...sec("rpo_googl", "0001652044", "Alphabet"),
  },
  {
    id: "rpo_msft", categoryId: "demand", sort: 8, name: "微软剩余履约义务（XBRL）", short: "微软 XBRL RPO",
    description: "SEC 公司事实中的剩余履约义务。简报采用官方指标页的商业 RPO 6,770 亿美元；若两者不同，以各自标注的口径为准。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", ...sec("rpo_msft", "0000789019", "Microsoft"),
  },
  {
    id: "rpo_orcl", categoryId: "demand", sort: 9, name: "Oracle 剩余履约义务（XBRL）", short: "Oracle RPO",
    description: "与简报引用的 6,640 亿美元是同一 XBRL 概念。自动刷新会在新的 10-Q 出来后续上。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", ...sec("rpo_orcl", "0001341439", "Oracle"),
  },
  {
    id: "rpo_big4", categoryId: "demand", sort: 10, name: "四大云剩余履约义务合计", short: "四大云 RPO 合计",
    description: "S&P Global 给出的 Alphabet、微软、Oracle、Amazon 合计约 2.5 万亿美元。这是报道中的合计，不是本站把上面几项相加。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "rpo_stock", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "S&P Global《The (now higher) price of intelligence》",
    sourceUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence",
    pageUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence",
  },
  {
    id: "ai_lab_share", categoryId: "demand", sort: 11, name: "积压订单中 Anthropic 与 OpenAI 的占比", short: "模型公司占积压比重",
    description: "S&P 称上述合计里，仍在亏损的 Anthropic 和 OpenAI 约占 40%。占比上升视为需求质量的压力，不是需求变强。",
    unit: "percent", unitHint: "占比，单位是百分点。例如 40 表示 40%。", input: "number", rule: "concentration", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "S&P Global《The (now higher) price of intelligence》",
    sourceUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence",
    pageUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence",
  },
  {
    id: "fcf_googl", categoryId: "cash", sort: 1, name: "Alphabet 近似自由现金流", short: "Alphabet 现金流",
    description: "单季经营活动现金流净额，减去同期购建长期资产现金支出。未扣租赁和其他投资，不等于公司自己定义的自由现金流。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign",
    ...sec("fcf_googl", "0001652044", "Alphabet"), methodLabel: FCF,
  },
  {
    id: "fcf_amzn", categoryId: "cash", sort: 2, name: "Amazon 近似自由现金流", short: "Amazon 现金流",
    description: "与 Alphabet 同一算法：经营现金流减资本开支。资本开支概念以最近仍在更新的 XBRL 标签为准。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign",
    ...sec("fcf_amzn", "0001018724", "Amazon"), methodLabel: FCF,
  },
  {
    id: "fcf_msft", categoryId: "cash", sort: 3, name: "Microsoft 近似自由现金流", short: "Microsoft 现金流",
    description: "经营现金流减资本开支。财季截止日按微软财年，不改写成日历季。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign",
    ...sec("fcf_msft", "0000789019", "Microsoft"), methodLabel: FCF,
  },
  {
    id: "fcf_meta", categoryId: "cash", sort: 4, name: "Meta 近似自由现金流", short: "Meta 现金流",
    description: "经营现金流减资本开支。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign",
    ...sec("fcf_meta", "0001326801", "Meta"), methodLabel: FCF,
  },
  {
    id: "fcf_orcl", categoryId: "cash", sort: 5, name: "Oracle 近似自由现金流", short: "Oracle 现金流",
    description: "经营现金流减资本开支。甲骨文财季与其他四家不完全对齐。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign",
    ...sec("fcf_orcl", "0001341439", "Oracle"), methodLabel: FCF,
  },
  {
    id: "fcf_big5", categoryId: "cash", sort: 6, name: "五大云近似自由现金流合计", short: "五大云现金流合计",
    description: "只加总截止日相差不超过 45 天的五个单季。这不是韩国国际金融中心的累计自由现金流。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign", allowManual: false,
    updateMethod: "derived", methodLabel: "自动 · 五家近似自由现金流加总",
    sourceName: "SEC EDGAR XBRL 加总", sourceUrl: "https://www.sec.gov/edgar/search/",
  },
  {
    id: "fcf_kcif", categoryId: "cash", sort: 7, name: "五大云累计自由现金流（KCIF 口径）", short: "KCIF 累计现金流",
    description: "截至 2026 年第三季度的累计自由现金流，韩国国际金融中心口径为 -183 亿美元。不要和上面的单季近似值混加。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "fcf_sign", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "首尔经济日报转述韩国国际金融中心",
    sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
    pageUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow",
  },
  {
    id: "ant_revenue", categoryId: "model", sort: 1, name: "Anthropic 收入", short: "Anthropic 收入",
    description: "基线来自 IPO 招股书：2026 年前 9 个月和 2025 年全年。期间长度不同。上市后的 10-Q 若进入 SEC 公司事实，自动刷新会写入新的单季，并标明是 GAAP 收入。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "unequal_revenue", allowManual: true,
    updateMethod: "sec", methodLabel: "自动核查 SEC · 季报未出则沿用招股书",
    sourceName: "Anthropic S-1/A",
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm",
    pageUrl: "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0002130357&type=10-&owner=exclude&count=10",
  },
  {
    id: "ant_adj_op", categoryId: "model", sort: 2, name: "Anthropic 调整后经营利润", short: "Anthropic 调整后利润",
    description: "非 GAAP。招股书同期 GAAP 净亏损约 1,040 亿美元，主要来自可转换票据等公允价值变动。XBRL 里没有这条调整后指标，季报数字需要人工录入；刷新会检查有没有新的 10-Q。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "adj_profit", allowManual: true,
    updateMethod: "page", methodLabel: "文件监测 · 调整后利润需人工",
    sourceName: "Anthropic S-1/A",
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm",
  },
  {
    id: "ant_ipo", categoryId: "model", sort: 3, name: "Anthropic 上市状态", short: "Anthropic 上市",
    description: "2026 年 11 月 18 日以每股 83 美元定价，募资 813 亿美元，11 月 19 日在纳斯达克上市，代码 ANT。刷新只检查 SEC 是否出现新文件，不从市价推断状态。",
    unit: "text", unitHint: "从状态里选一档，并在备注里写来源。", input: "status", rule: "ipo_status", allowManual: true,
    updateMethod: "page", methodLabel: "文件监测 · 状态需人工",
    sourceName: "Anthropic 定价公告",
    sourceUrl: "https://www.anthropic.com/news/anthropic-prices-initial-public-offering",
    statuses: [
      { id: "listed", label: "已定价上市" },
      { id: "pending", label: "尚未定价" },
      { id: "delayed", label: "推迟" },
      { id: "withdrawn", label: "撤回" },
    ],
  },
  {
    id: "oai_2026_outlook", categoryId: "model", sort: 4, name: "OpenAI 2026 年收入预期", short: "OpenAI 2026 收入预期",
    description: "公司对投资者说的 2026 年收入约 350 亿美元，由媒体转述，不是已实现收入，也没有 SEC 文件。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "CoinDesk 转述（2026-12-01）",
    sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
    pageUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
  },
  {
    id: "oai_2027_outlook", categoryId: "model", sort: 5, name: "OpenAI 2027 年收入预期", short: "OpenAI 2027 收入预期",
    description: "公司对投资者说的 2027 年收入 1,050 亿美元。与 2026 年预期是不同年份，不互相当成上一期。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guidance_level", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "CoinDesk 转述（2026-12-01）",
    sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
    pageUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
  },
  {
    id: "oai_financing", categoryId: "model", sort: 6, name: "OpenAI 融资与 IPO 进展", short: "OpenAI 融资",
    description: "CoinDesk 2026 年 12 月 1 日报道：约 200 亿美元一轮融资遇阻，IPO 推迟。状态用分档记录，避免把报道改写成精确融资金额。",
    unit: "text", unitHint: "从状态里选一档。", input: "status", rule: "financing_status", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "CoinDesk（2026-12-01）",
    sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
    pageUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation",
    statuses: [
      { id: "strained", label: "融资困难或 IPO 推迟" },
      { id: "closed", label: "本轮融资完成" },
      { id: "filed", label: "已提交上市申请" },
      { id: "quiet", label: "无新的公开进展" },
    ],
  },
  {
    id: "spread_dc", categoryId: "credit", sort: 1, name: "数据中心项目债利差变动", short: "数据中心项目债",
    description: "过去三个月利差中位数的变化，不是利差的绝对水平。没有公开的稳定机器可读利差接口，新数需要人工录入。",
    unit: "bp", unitHint: "三个月利差变动，单位是基点。走阔填正数，收窄填负数。", input: "number", rule: "spread", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Reuters / LSEG，经 Investing.com 转述（2026-12-02）",
    sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
    pageUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
  },
  {
    id: "spread_hyper", categoryId: "credit", sort: 2, name: "大型云厂商利差变动", short: "大型云厂商利差",
    description: "同一篇文章里，大型云厂商过去三个月利差只走阔约 18 个基点。用来对照项目债和 neocloud 有没有扩散到这一层。",
    unit: "bp", unitHint: "三个月利差变动，单位是基点。", input: "number", rule: "spread", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Reuters / LSEG，经 Investing.com 转述（2026-12-02）",
    sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
    pageUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
  },
  {
    id: "spread_orcl", categoryId: "credit", sort: 3, name: "Oracle 利差变动", short: "Oracle 利差",
    description: "同一窗口内 Oracle 走阔约 178 个基点，明显宽于大型云厂商整体的 18 个基点。",
    unit: "bp", unitHint: "三个月利差变动，单位是基点。", input: "number", rule: "spread", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Reuters / LSEG，经 Investing.com 转述（2026-12-02）",
    sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
    pageUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
  },
  {
    id: "spread_cw", categoryId: "credit", sort: 4, name: "CoreWeave 无担保债利差变动", short: "CoreWeave 利差",
    description: "四只无担保债券利差中位数走阔约 557 个基点，收益率约 17.5%。收益率是来源给出的约数，写在备注里，不单列成精确值。",
    unit: "bp", unitHint: "三个月利差变动，单位是基点。", input: "number", rule: "spread", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Reuters / LSEG，经 Investing.com 转述（2026-12-02）",
    sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
    pageUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354",
  },
  {
    id: "nvda_revenue", categoryId: "chips", sort: 1, name: "NVIDIA 季度收入", short: "NVIDIA 收入",
    description: "来自 10-Q XBRL 的季度收入。2027 财年第三季度截至 2026 年 10 月 25 日。新闻稿上的同比会作为基线；自动刷新若能找到上年同期，会改用计算值并注明。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "chip_demand", ...sec("nvda_revenue", "0001045810", "NVIDIA"),
  },
  {
    id: "nvda_dc_revenue", categoryId: "chips", sort: 2, name: "NVIDIA 数据中心季度收入", short: "NVIDIA 数据中心",
    description: "新闻稿中的数据中心收入。公司事实接口没有稳定的数据中心分部行，所以不从总收入里拆。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "chip_demand", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "NVIDIA 2027 财年第三季度业绩新闻稿",
    sourceUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/",
    pageUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/",
  },
  {
    id: "nvda_guide", categoryId: "chips", sort: 3, name: "NVIDIA 下一季收入指引", short: "NVIDIA 收入指引",
    description: "第四季度收入指引 1,300 亿美元，上下 3%，不含来自中国的数据中心计算收入。判断时会和最近一季实际收入比较。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "guide_vs_actual", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "NVIDIA 2027 财年第三季度业绩新闻稿",
    sourceUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/",
    pageUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/",
  },
  {
    id: "tsmc_revenue", categoryId: "chips", sort: 4, name: "台积电季度收入", short: "台积电收入",
    description: "2026 年第三季度收入 467.2 亿美元，环比 16.2%，高性能计算占 68%。公司事实里的台积电数字主要是年报，季度仍用来源报道，刷新只检查页面。",
    unit: "yi_usd", unitHint: YI, input: "number", rule: "disclosed_qoq", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "CNBC 对台积电 2026 年第三季度的报道",
    sourceUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html",
    pageUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html",
  },
  {
    id: "tsmc_capex_guide", categoryId: "chips", sort: 5, name: "台积电 2026 年资本开支区间", short: "台积电资本开支区间",
    description: "公司称 2026 年资本开支维持 600–640 亿美元。不取中点。下沿和上沿都要填，判断只比较上沿。",
    unit: "text", unitHint: "下沿和上沿都填亿美元。", input: "range", rule: "range_guide", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "CNBC 对台积电 2026 年第三季度的报道",
    sourceUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html",
    pageUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html",
  },
  {
    id: "mem_inventory", categoryId: "chips", sort: 6, name: "内存库存", short: "内存库存",
    description: "KB 证券称库存不到 10 天，是历史低位。基线不写成某一个精确天数。以后若有精确天数，按天录入。",
    unit: "text", unitHint: "可以写“不到 10 天”，或在备注里给出来源。若要改成精确天数，填数字（天）。", input: "text", rule: "memory_tightness", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "KB 证券，经 Chosunbiz 报道（2026-12-01）",
    sourceUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/",
    pageUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/",
  },
  {
    id: "mem_supply", categoryId: "chips", sort: 7, name: "DRAM 供给覆盖需求的比例", short: "DRAM 供需",
    description: "KB 证券称供给只能满足需求的 50%–60%。保留区间。价格何时见顶，卖方预测互相矛盾，本站不选一家当成事实。",
    unit: "text", unitHint: "填写区间上沿（百分数），例如 60。备注里可写完整区间。", input: "number", rule: "supply_gap", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "KB 证券，经 Chosunbiz 报道（2026-12-01）",
    sourceUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/",
    pageUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/",
  },
  {
    id: "moratorium_states", categoryId: "power", sort: 1, name: "实施数据中心部分暂停的州", short: "州级暂停",
    description: "Ballotpedia：截至 2026 年 12 月 2 日，6 个州对数据中心许可或税收优惠实施部分暂停。",
    unit: "count", unitHint: "州的数量，填整数。", input: "number", rule: "moratorium", allowManual: true,
    countSuffix: " 个州",
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Ballotpedia（2026-12-03）",
    sourceUrl: "https://news.ballotpedia.org/2026/12/03/six-states-have-active-moratoriums-on-data-center-permitting-or-tax-incentives/",
    pageUrl: "https://news.ballotpedia.org/2026/12/03/six-states-have-active-moratoriums-on-data-center-permitting-or-tax-incentives/",
  },
  {
    id: "power_gap", categoryId: "power", sort: 2, name: "美国数据中心电力缺口", short: "电力缺口",
    description: "摩根士丹利 2026 年 12 月 1 日：2026–2028 年用电需求 116GW，计入在建电力和电网可用供给后缺口 70GW，尚未计入提前通电方案。这是多年累计测算，不是单季用电。",
    unit: "gw", unitHint: "缺口，单位是 GW。", input: "number", rule: "power_gap", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "摩根士丹利《Power in Short Supply》",
    sourceUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html",
    pageUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html",
  },
  {
    id: "turbine_backlog", categoryId: "power", sort: 3, name: "燃气轮机订单积压", short: "燃气轮机交付",
    description: "同一篇摩根士丹利材料称燃气轮机订单积压排到 2029 年。记录排到的年份，不把“排到 2029”换成交付台数。",
    unit: "text", unitHint: "填写积压排到的年份，例如 2029。", input: "year", rule: "turbine", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "摩根士丹利《Power in Short Supply》",
    sourceUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html",
    pageUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html",
  },
  {
    id: "mckinsey_ebit", categoryId: "adoption", sort: 1, name: "麦肯锡调查：AI 对 EBIT 有贡献的比例", short: "麦肯锡 EBIT 贡献",
    description: "2026 年调查中 37% 的受访者说 AI 对企业 EBIT 有贡献，来源写明与上年基本持平。高绩效者（至少 5% 的 EBIT 归因于 AI）约 6%，同样持平，写在备注里。",
    unit: "percent", unitHint: "受访者比例，单位是百分点。", input: "number", rule: "ebit_share", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "麦肯锡《The State of AI: Global Survey 2026》",
    sourceUrl: "https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai",
    pageUrl: "https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai",
  },
  {
    id: "btos_ai", categoryId: "adoption", sort: 2, name: "Census BTOS 企业 AI 使用率", short: "企业 AI 使用率",
    description: "美国雇主企业在过去两周内使用 AI 的比例，取全国估计、回答“是”。官方问卷措辞在 2025 年底改为“任一业务职能”，2026 年的下载文件又称 Super Intelligence（原 AI）。基线 24.2% 对应参考期 10 月 5–18 日；自动刷新写入更新的双周。",
    unit: "percent", unitHint: "回答“是”的百分比。例如 24.6 表示 24.6%。", input: "number", rule: "usage_pp", allowManual: true,
    updateMethod: "census", methodLabel: "自动 · 人口普查局 BTOS",
    sourceName: "美国人口普查局 Business Trends and Outlook Survey",
    sourceUrl: "https://www.census.gov/hfp/btos/downloads/National.xlsx",
    pageUrl: "https://www.census.gov/hfp/btos/downloads/National.xlsx",
  },
  {
    id: "canaries_gap", categoryId: "jobs", sort: 1, name: "高暴露职业年轻人就业差距", short: "年轻人就业差距",
    description: "斯坦福 Canaries：AI 暴露度最高的职业里，22–25 岁就业比低暴露职业的同龄人趋势低 19%，作者写明差距在扩大，并声明这是描述性早期信号，不是因果估计。数据截至 2026 年 6 月，2026 年 8 月 12 日修订。",
    unit: "percent", unitHint: "差距，单位是百分点。扩大填更大的数。", input: "number", rule: "employment_gap", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "斯坦福数字经济实验室 Canaries in the Coal Mine?",
    sourceUrl: "https://digitaleconomy.stanford.edu/publication/canaries-in-the-coal-mine-six-facts-about-the-recent-employment-effects-of-artificial-intelligence/",
    pageUrl: "https://digitaleconomy.stanford.edu/publication/canaries-in-the-coal-mine-six-facts-about-the-recent-employment-effects-of-artificial-intelligence/",
  },
  {
    id: "metr_doubling", categoryId: "tech", sort: 1, name: "METR 任务时长翻倍周期", short: "METR 翻倍周期",
    description: "2026 年 11 月 20 日更新：合并题库上，AI 能完成的任务时长大约每 3.6 个月翻一倍，95% 置信区间 2.1–4.9 个月。",
    unit: "months", unitHint: "翻倍所需月数。越短表示能力进步越快。", input: "number", rule: "doubling", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "METR 2026 年第四季度能力更新",
    sourceUrl: "https://metr.org/blog/2026-11-20-q4-2026-capability-update/",
    pageUrl: "https://metr.org/blog/2026-11-20-q4-2026-capability-update/",
  },
  {
    id: "epoch_cost", categoryId: "tech", sort: 2, name: "Epoch 推理成本季度降幅", short: "推理成本降幅",
    description: "达到同一性能的成本，从 2023 年起大约每季度下降 47%。这里记的是降幅，不是价格水平。",
    unit: "percent", unitHint: "每季度下降的百分比。例如 47 表示每季下降 47%。", input: "number", rule: "cost_decline", allowManual: true,
    updateMethod: "page", methodLabel: PAGE,
    sourceName: "Epoch AI《The plunging price of thought》",
    sourceUrl: "https://epoch.ai/publications/the-plunging-price-of-thought",
    pageUrl: "https://epoch.ai/publications/the-plunging-price-of-thought",
  },
];

const brief = "研究简报基线（2026-12-10）";

export const seeds: Seed[] = [
  { indicatorId: "capex_2026", asOf: "2026-09-30", numericValue: 8000, note: "简报到 2026-12-10 仍沿用约 8,000 亿美元这一 2026 年市场口径。它不是五家季报相加。", sourceName: "Seilern（引述高盛）", sourceUrl: "https://www.seilernfunds.com/blog/buy-now-expense-later/", periodLabel: "2026 年全年口径" },
  { indicatorId: "capex_2027_kcif", asOf: "2026-12-03", numericValue: 11840, note: "KCIF 预测 2027 年约 1.184 万亿美元，同比大约 +48%。机构预测，不是公司指引。", sourceName: "韩国国际金融中心，经首尔经济日报", sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow", periodLabel: "2027 年预测" },
  { indicatorId: "capex_2027_high", asOf: "2026-12-10", numericValue: 15200, note: "简报引述 Nicholas Mugalli 约 1.52 万亿美元。没有单独公开链接，日期用简报整理日。", sourceName: brief, sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow", periodLabel: "2027 年预测上沿" },
  { indicatorId: "capex_2028_ms", asOf: "2026-11-18", numericValue: 18000, note: "大摩估计由 2027 年 1.7 万亿增至 2028 年 1.8 万亿，增速约 6%。1.7 万亿不记为本指标上一期。", sourceName: "摩根士丹利", sourceUrl: "https://www.morganstanley.com/insights/articles/stock-market-investment-outlook-2027", periodLabel: "2028 年预测" },
  { indicatorId: "gcp_revenue", asOf: "2026-09-30", numericValue: 307, note: "同比 +103%。云业务收入，不是集团总收入。", sourceName: "Alphabet 业绩附件", sourceUrl: "https://www.sec.gov/Archives/edgar/data/1652044/000165204426000080/googexhibit991q32026.htm", periodLabel: "2026 年第三季度", extra: { yoy: 103, yoySource: "disclosed" } },
  { indicatorId: "aws_revenue", asOf: "2026-09-30", numericValue: 460, note: "同比 +39%。", sourceName: "Amazon 新闻稿", sourceUrl: "https://ir.aboutamazon.com/news-release/news-release-details/2026/Amazon-com-Announces-Third-Quarter-Results/default.aspx", periodLabel: "2026 年第三季度", extra: { yoy: 39, yoySource: "disclosed" } },
  { indicatorId: "azure_yoy", asOf: "2026-09-30", numericValue: 48, note: "FY27 第一季度。简报没有给当季金额。", sourceName: "微软投资者指标", sourceUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics", periodLabel: "FY27 第一季度", extra: { yoy: 48, yoySource: "disclosed" } },
  { indicatorId: "gcp_backlog", asOf: "2026-09-30", numericValue: 5610, note: "电话会口径的云业务积压，不是 XBRL 公司整体剩余履约义务。", sourceName: "Alphabet 电话会", sourceUrl: "https://www.fool.com/earnings/call-transcripts/2026/10/29/alphabet-googl-q3-2026-earnings-call-transcript/", periodLabel: "截至 2026-09-30" },
  { indicatorId: "aws_backlog", asOf: "2026-09-30", numericValue: 5780, note: "电话会口径，MarketWatch 转述。", sourceName: "MarketWatch", sourceUrl: "https://www.marketwatch.com/livecoverage/amazon-earnings-stock-results-amzn-q3/card/amazon-s-cloud-backlog-balloons-to-578-billion-xMrJvfgzlcYLHCXs4Csf", periodLabel: "截至 2026-09-30" },
  { indicatorId: "msft_rpo_official", asOf: "2026-09-30", numericValue: 6770, note: "官方指标页的商业 RPO。有媒体写 6,670 亿美元，简报采用官方的 6,770 亿。", sourceName: "微软投资者指标", sourceUrl: "https://www.microsoft.com/en-us/investor/earnings/fy-2027-q1/metrics", periodLabel: "FY27 第一季度" },
  { indicatorId: "rpo_orcl", asOf: "2026-08-31", numericValue: 6640, note: "与 XBRL 剩余履约义务同一口径。自动刷新成功后，同一天的数以 SEC 为准。", sourceName: "Oracle FY27 第一季度业绩", sourceUrl: "https://www.oracle.com/news/announcement/q1fy27-earnings-release-2026-09-10/", periodLabel: "截至 2026-08-31" },
  { indicatorId: "rpo_big4", asOf: "2026-12-01", numericValue: 25000, note: "来源只写到 2026 年 12 月，日期取该月 1 日，表示月份精度，不是精确发布日。", sourceName: "S&P Global", sourceUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence", periodLabel: "2026 年 12 月" },
  { indicatorId: "ai_lab_share", asOf: "2026-12-01", numericValue: 40, note: "Anthropic 与 OpenAI 合计约占四大云剩余履约义务的 40%。日期同样只精确到月份。", sourceName: "S&P Global", sourceUrl: "https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/11/the-now-higher-price-of-intelligence", periodLabel: "2026 年 12 月" },
  { indicatorId: "fcf_kcif", asOf: "2026-09-30", numericValue: -183, note: "截至第三季度的累计自由现金流，KCIF 口径，不是本站单季近似值的合计。报道日为 2026-12-03。", sourceName: "韩国国际金融中心", sourceUrl: "https://en.sedaily.com/economy/2026/12/03/us-big-tech-ai-spending-to-top-1-trillion-in-2027-may-slow", periodLabel: "截至 2026 年第三季度累计" },
  { indicatorId: "ant_revenue", asOf: "2025-12-31", numericValue: 45.85, note: "2025 年全年收入。", sourceName: "Anthropic S-1/A", sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm", periodLabel: "2025 年全年", extra: { span: "fy" } },
  { indicatorId: "ant_revenue", asOf: "2026-09-30", numericValue: 332.42, note: "2026 年前 9 个月。与 2025 年全年期间长度不同。", sourceName: "Anthropic S-1/A", sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm", periodLabel: "2026 年前 9 个月", extra: { span: "9m" } },
  { indicatorId: "ant_adj_op", asOf: "2025-09-30", numericValue: -31.33, note: "2025 年前 9 个月调整后经营利润为亏损。", sourceName: "Anthropic S-1/A", sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm", periodLabel: "2025 年前 9 个月", extra: { span: "9m" } },
  { indicatorId: "ant_adj_op", asOf: "2026-09-30", numericValue: 40.81, note: "2026 年前 9 个月调整后经营利润。同期 GAAP 净亏损约 1,040 亿美元，主要来自可转换票据等公允价值变动。", sourceName: "Anthropic S-1/A", sourceUrl: "https://www.sec.gov/Archives/edgar/data/2130357/000162828026072484/anthropicpbc-sx1ax2.htm", periodLabel: "2026 年前 9 个月", extra: { span: "9m" } },
  { indicatorId: "ant_ipo", asOf: "2026-11-19", numericValue: null, displayValue: "已按每股 83 美元定价，募资 813 亿美元，11 月 19 日上市，代码 ANT", note: "简报采用 813 亿美元，不含未单独核实的超额配售。", sourceName: "Anthropic 定价公告", sourceUrl: "https://www.anthropic.com/news/anthropic-prices-initial-public-offering", periodLabel: "2026-11-18 定价", extra: { status: "listed" } },
  { indicatorId: "oai_2026_outlook", asOf: "2026-12-01", numericValue: 350, note: "公司对投资者的预期，媒体转述，不是已实现收入。", sourceName: "CoinDesk", sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation", periodLabel: "2026 年预期" },
  { indicatorId: "oai_2027_outlook", asOf: "2026-12-01", numericValue: 1050, note: "公司对投资者的 2027 年预期，不是已实现收入。", sourceName: "CoinDesk", sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation", periodLabel: "2027 年预期" },
  { indicatorId: "oai_financing", asOf: "2026-12-01", numericValue: null, displayValue: "约 200 亿美元一轮融资遇阻，IPO 推迟", note: "媒体转述，未经公司正式披露。不把报道里的目标金额写成已募集金额。", sourceName: "CoinDesk", sourceUrl: "https://www.coindesk.com/markets/2026/12/01/openai-struggles-to-close-usd20-billion-round-after-cutting-valuation", extra: { status: "strained" } },
  { indicatorId: "spread_dc", asOf: "2026-12-02", numericValue: 118, note: "过去三个月数据中心项目债利差中位数走阔。", sourceName: "Reuters / LSEG", sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
  { indicatorId: "spread_hyper", asOf: "2026-12-02", numericValue: 18, note: "过去三个月大型云厂商利差走阔。", sourceName: "Reuters / LSEG", sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
  { indicatorId: "spread_orcl", asOf: "2026-12-02", numericValue: 178, note: "过去三个月 Oracle 利差走阔，宽于大型云厂商整体。", sourceName: "Reuters / LSEG", sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
  { indicatorId: "spread_cw", asOf: "2026-12-02", numericValue: 557, note: "四只无担保债利差中位数走阔。来源称收益率约 17.5%，是约数。", sourceName: "Reuters / LSEG", sourceUrl: "https://www.investing.com/news/stock-market-news/analysisai-debtselloff-exposes-growing-divide-in-financing-its-growth-5060354" },
  { indicatorId: "nvda_revenue", asOf: "2026-10-25", numericValue: 1158, note: "新闻稿：收入 1,158 亿美元，同比 +103%。自动刷新若拿到 XBRL，同一截止日以 SEC 数字为准。", sourceName: "NVIDIA 新闻稿", sourceUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/", periodLabel: "2027 财年第三季度", extra: { yoy: 103, yoySource: "disclosed", span: "quarter" } },
  { indicatorId: "nvda_dc_revenue", asOf: "2026-10-25", numericValue: 1076, note: "数据中心收入同比 +110%。", sourceName: "NVIDIA 新闻稿", sourceUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/", periodLabel: "2027 财年第三季度", extra: { yoy: 110, yoySource: "disclosed" } },
  { indicatorId: "nvda_guide", asOf: "2026-11-17", numericValue: 1300, note: "下一季指引 ±3%，不含来自中国的数据中心计算收入。", sourceName: "NVIDIA 新闻稿", sourceUrl: "https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Third-Quarter-Fiscal-2027/", periodLabel: "2027 财年第四季度指引", extra: { tolerance: 0.03 } },
  { indicatorId: "tsmc_revenue", asOf: "2026-09-30", numericValue: 467.2, note: "环比 +16.2%。高性能计算占收入 68%。", sourceName: "CNBC", sourceUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html", periodLabel: "2026 年第三季度", extra: { qoq: 16.2 } },
  { indicatorId: "tsmc_capex_guide", asOf: "2026-10-15", numericValue: null, displayValue: "600–640 亿美元", note: "公司称 2026 年资本开支维持这一区间。", sourceName: "CNBC", sourceUrl: "https://www.cnbc.com/2026/10/15/tsmc-third-quarter-profit-global-ai-.html", periodLabel: "2026 年资本开支指引", extra: { low: 600, high: 640 } },
  { indicatorId: "mem_inventory", asOf: "2026-12-01", numericValue: null, displayValue: "不到 10 天", note: "历史低位。不写成精确的 10 天或 9 天。", sourceName: "KB 证券", sourceUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/", extra: { bound: "under_10_days" } },
  { indicatorId: "mem_supply", asOf: "2026-12-01", numericValue: null, displayValue: "只能满足需求的 50%–60%", note: "区间，不取中点。2027 年位元出货与价格的卖方预测互相矛盾，不在这里选边。", sourceName: "KB 证券", sourceUrl: "https://biz.chosun.com/en/en-finance/2026/12/01/XWAFKAHOZ5HAZMBFJBSG2BFZ24/", extra: { coverageHigh: 60 } },
  { indicatorId: "moratorium_states", asOf: "2026-12-02", numericValue: 6, note: "文章发布于 12 月 3 日，统计截至 12 月 2 日。", sourceName: "Ballotpedia", sourceUrl: "https://news.ballotpedia.org/2026/12/03/six-states-have-active-moratoriums-on-data-center-permitting-or-tax-incentives/" },
  { indicatorId: "power_gap", asOf: "2026-12-01", numericValue: 70, note: "需求 116GW，缺口 70GW，未计入提前通电方案。2026–2028 年累计测算。", sourceName: "摩根士丹利", sourceUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html", periodLabel: "2026–2028 年测算" },
  { indicatorId: "turbine_backlog", asOf: "2026-12-01", numericValue: null, displayValue: "订单积压排到 2029 年", note: "没有交付台数，只记录年份。", sourceName: "摩根士丹利", sourceUrl: "https://www.morganstanley.com/im/en-gb/intermediary-investor/insights/articles/power-in-short-supply.html", extra: { throughYear: 2029 } },
  { indicatorId: "mckinsey_ebit", asOf: "2026-08-25", numericValue: 37, note: "来源写明与上年基本持平。把至少 5% 的 EBIT 归因于 AI 的比例约 6%，同样持平。不另造上年调查日期。", sourceName: "麦肯锡", sourceUrl: "https://www.mckinsey.com/capabilities/quantumblack/our-insights/the-state-of-ai", extra: { vsPriorYear: "flat" } },
  { indicatorId: "btos_ai", asOf: "2026-10-18", numericValue: 24.2, note: "简报引用的参考期 2026-10-05 至 2026-10-18。自动刷新会补上更新的双周，同一天以普查局文件为准。", sourceName: "美国人口普查局 BTOS", sourceUrl: "https://www.census.gov/hfp/btos/downloads/National.xlsx", periodLabel: "参考期 2026-10-05 至 2026-10-18" },
  { indicatorId: "canaries_gap", asOf: "2026-06-30", numericValue: 19, note: "ADP 工资数据截至 2026 年 6 月，论文 2026-08-12 修订。来源写明差距在扩大，且不是因果估计。", sourceName: "斯坦福数字经济实验室", sourceUrl: "https://digitaleconomy.stanford.edu/publication/canaries-in-the-coal-mine-six-facts-about-the-recent-employment-effects-of-artificial-intelligence/", periodLabel: "数据截至 2026 年 6 月", extra: { stated: "widening" } },
  { indicatorId: "metr_doubling", asOf: "2026-11-20", numericValue: 3.6, note: "95% 置信区间 2.1–4.9 个月。判断用 3.6 这个点估计，区间写在这里备查。", sourceName: "METR", sourceUrl: "https://metr.org/blog/2026-11-20-q4-2026-capability-update/" },
  { indicatorId: "epoch_cost", asOf: "2026-09-22", numericValue: 47, note: "从 2023 年起，达到同一性能的成本大约每季度下降的幅度。", sourceName: "Epoch AI", sourceUrl: "https://epoch.ai/publications/the-plunging-price-of-thought" },
];

export function indicatorById(id: string): Indicator | undefined {
  return indicators.find((item) => item.id === id);
}

export function categoryOf(id: string) {
  return categories.find((category) => category.id === id);
}
