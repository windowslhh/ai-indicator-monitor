# AI 行业观察指标监测台

对照 2026 年 12 月 10 日研究简报里的十类观察指标，做一件具体的事：把已经公开的读数放在一处，按写明的规则判断方向。

数字只来自三类地方：SEC 公司事实、美国人口普查局 BTOS 工作簿，以及简报里已经写明的基线。拉不到的来源保持上一次核实过的数，并标成未更新。程序不会补估计值，也不会把不同口径加在一起假装成同一个数。

页面上的「偏积极 / 中性 / 偏消极」是监测信号，用来跟踪简报里的分歧（投入是否还在加、需求是否还在、现金流何时转正、信用和电力是否变紧）。这不是买卖建议。

## 环境

需要 Node.js 22 或更新版本。数据库用的是 Node 自带的 `node:sqlite`，不用另外装数据库。

## 本地运行

```bash
npm install
npm start
```

浏览器打开 http://127.0.0.1:8787 。`docs/screenshots/` 里有一次真实刷新之后的页面截图。

第一次启动只有简报基线。资本开支、现金流、部分剩余履约义务、NVIDIA 收入和企业 AI 使用率要等刷新之后才有自动读数。在页面上点「立即刷新」，或另开一个终端：

```bash
npm run refresh
```

刷新会连 SEC、人口普查局和各来源页面，通常要一分钟上下。SEC 要求请求带说明身份的 User-Agent，可以用环境变量换掉默认值：

```bash
SEC_USER_AGENT="your-name your-email" npm run refresh
```

## 离线快照

监测站本身要开着进程才能打开。如果只想要一份随时能用浏览器打开的页面，在刷新之后导出一个不连服务器的 HTML：

```bash
npm run refresh
npm run export-static
```

生成的文件是 `dist-static/index.html`。用浏览器直接打开它即可，不需要 `npm start`，打开时也不访问网络。筛选、搜索和每项指标的历史曲线都在文件里面。快照时间写在页头。刷新按钮和手工录入不会出现。来源链接仍然可以点，那是你自己打开出处，不是页面在后台取数。

这份文件不会随数据库自动变。要换成新数，先再跑一次 `npm run refresh`，然后重新导出。`dist-static/` 不进版本库。

测试和类型检查：

```bash
npm test
npx tsc --noEmit
```

## 公开网页（GitHub Pages）

公开网站是 https://windowslhh.github.io/ai-indicator-monitor/ 。它由 GitHub Actions 里的 “Refresh and publish” 工作流每天北京时间 07:30 重新构建并发布。仓库接上之后，不需要再开着这台机器，也不需要 Cursor 或 Grok 参与。

工作流在 `.github/workflows/refresh-pages.yml`。它会在三种情况下运行：每天 23:30 UTC（北京时间 07:30）、在 Actions 页面手动运行，以及向 `main` 推送。定时任务只在默认分支（一般是 `main`）上生效，所以这个文件要在 `main` 上。

每一轮做这些事：安装依赖并跑测试；先从 Actions 缓存恢复 `data/monitor.db`，缓存没有时再从 `data` 分支拿；两边都没有，就从简报基线起一个新库。然后 `npm run refresh`、`npm run export-static`，把数据库写回缓存，并提交到 `data` 分支当备份。`main` 上的 `data/` 仍然被 git 忽略。最后把 `dist-static/` 发布到 GitHub Pages。访问 SEC 时的 User-Agent 只带联系邮箱，不带 GitHub 地址，否则 SEC 会返回 403。

启用页面：

1. 把这个项目推到 GitHub 的 `main`。
2. 打开仓库的 Settings → Pages，Source 选 **GitHub Actions**。
3. Settings → Actions → General → Workflow permissions 选 **Read and write**，否则写不了 `data` 分支，也发布不了 Pages。
4. 到 Actions 里打开 “Refresh and publish”，用 **Run workflow** 跑第一次。不必等到第二天早上。

刷新失败（比如 SEC 暂时拒绝云服务器）时，这一轮仍会用已经有的库导出页面，站点不会空掉。缓存大约七天不用会被 GitHub 清掉；`data` 分支是更持久的那一份。

公开网址需要仓库是公开的。私有仓库的 Pages 通常只有自己能看，或者要付费计划。

## 定时刷新

`npm start` 时进程里会排一个定时任务，默认每天 07:30（北京时间，`Asia/Shanghai`）。到点跑的就是 `npm run refresh` 那一套：SEC、BTOS、来源页面指纹、五家合计。

可以改：

| 变量 | 默认 | 作用 |
|---|---|---|
| `PORT` | `8787` | 端口 |
| `HOST` | `127.0.0.1` | 监听地址。放到服务器上用 `0.0.0.0` |
| `DATA_DIR` | `./data` | SQLite 文件目录。部署时指到持久卷 |
| `REFRESH_CRON` | `30 7 * * *` | 五段 cron 表达式 |
| `REFRESH_TZ` | `Asia/Shanghai` | 上式所用时区 |
| `SEC_USER_AGENT` | 内置说明 | 访问 SEC 时的 User-Agent |

同一时间只会跑一轮刷新。页面上的「立即刷新」和定时任务共用这把锁。

如果不想让网站进程自己定时，可以用系统 cron 只调命令：

```bash
cd /path/to/app && /usr/bin/npm run refresh
```

## 哪些会自动更新，哪些要人工录入

自动，来自 SEC EDGAR 的 XBRL 公司事实（10-Q / 10-K）：

- Alphabet、Amazon、Microsoft、Meta、Oracle 的单季资本开支。若报表只有年初至今的累计数，单季用相邻累计数相减，卡片备注会写明，负数结果直接丢掉。
- 上面五家的近似自由现金流：同期经营活动现金流净额减去购建长期资产的现金支出。这不是公司自己定义的自由现金流，租赁和其他投资没有扣。
- 五家截止日相差不超过 45 天才加总。缺一家，或者有一家这次没拉到，合计不重算。
- Alphabet、微软、Oracle 的剩余履约义务（公司整体口径）。Amazon 的这条 XBRL 太旧，不会被写成当前值。
- NVIDIA 季度收入。能找到约一年前的同期时，同比由这两笔相除，并注明是算出来的。
- Anthropic 收入：只有公司事实里出现近期季度收入才写入。目前招股书基线仍在；刷新会看有没有新的 10-Q，但不会编一个季报数字。

自动，来自人口普查局：

- Census BTOS 全国企业 AI 使用率。下载官方 `National.xlsx`，取「过去两周本企业是否使用 AI」回答 Yes 的全国估计。简报里的 24.2% 是参考期 2026-10-05 至 2026-10-18；文件里若已有更新的双周，最新值以文件为准。

页面监测，数字要人工录入：

刷新会抓来源页面的正文指纹。页面没变就记「无变化」。正文变了，数值不动，卡片提示你确认或录入。页面打不开、正文过短（多半是付费墙或必须执行脚本），标成未更新，原来的数留着。

这一类包括：2026–2028 年资本开支的机构预测、Google Cloud / AWS / Azure 的云业务收入或增速、云积压和微软商业 RPO、四大云 RPO 合计及模型公司占比、KCIF 累计自由现金流、OpenAI 的收入预期和融资状态、四项信用利差、NVIDIA 数据中心收入和下一季指引、台积电季度和资本开支区间、内存库存和 DRAM 供给、州级暂停、电力缺口、燃气轮机积压年份、麦肯锡 EBIT 比例、斯坦福年轻人就业差距、METR 翻倍周期、Epoch 成本降幅。

Anthropic 的调整后经营利润和上市状态也不从 XBRL 改写。刷新只报告 SEC 上最新一份文件；新的调整后利润要用页面底部的表单录入。

人工录入在页面底部。金额单位是亿美元（307 表示 307 亿美元）。同一天若同时有自动数和人工数，展示人工录入的那条，方便纠正解析错误。

## 判断怎么做

每张卡片都写出了规则全文。规则只做三件事里的一件：和上一期比、看来源已经写明的同比或环比、或者用规则里写死的门槛（例如利差走阔超过 10 个基点、翻倍周期短于 6 个月）。

几个容易误读的口径：

- 资本开支环比落在 ±2% 以内，记偏消极。简报要看的就是「有没有出现环比持平的季度」。
- 近似自由现金流仍为负但缺口收窄，记中性，不记偏积极。要转正才算偏积极。
- 积压订单里未盈利模型公司占比上升，记偏消极。这是在看需求的构成，不是在看需求变强。
- Anthropic 2026 年前 9 个月和 2025 年全年长度不同，不计算百分比增速。
- 麦肯锡「与上年持平」只按来源的这句话记无变化，不另造一个上年日期。
- 内存「不到 10 天」保持这句话，不写成 9 天或 10 天。DRAM 供给保留 50%–60% 的区间，不取中点。

顶部的一段话是这些判断的计数和举例，同样不是操作建议。

## 部署

数据在 `DATA_DIR/monitor.db`。换机器时把这个目录一起带走，历史才还在。

用 Docker 时把数据卷挂到 `/data`：

```bash
docker build -t ai-indicator-monitor .
docker run --rm -p 8787:8787 -v ai-monitor-data:/data -e SEC_USER_AGENT="your-name your-email" ai-indicator-monitor
```

镜像里 `HOST=0.0.0.0`。容器一直开着，定时任务就在这个进程里。

不用 Docker、用 systemd 时，工作目录设在项目根，`Environment=HOST=0.0.0.0`、`DATA_DIR=/var/lib/ai-indicator-monitor`，`ExecStart` 用 `npm start`。先手动跑一次 `npm run refresh`，确认 SEC 和人口普查局都能通。

## 目录

- `src/catalog.ts`：指标、规则编号、简报基线
- `src/sec.ts`、`src/census.ts`：自动源
- `src/judgments.ts`：判断规则，和页面上的文字是同一份
- `src/refresh.ts`：一轮刷新
- `public/`：页面

## 免责声明

本站整理的是公开资料和既定规则下的方向判断，不预测股价，不构成任何证券的买卖建议。招股书、新闻稿和卖方报告的口径并不相同，卡片上的名称和备注用来区分它们。
