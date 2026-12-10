const app = document.querySelector("#app");
let payload = null;
let filter = "all";

function isStatic() {
  return Boolean(payload && payload.static);
}

function formatSnapshot(iso) {
  if (!iso) return "未知时间";
  return new Date(iso).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hourCycle: "h23" });
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sparkline(history, wide) {
  const points = history.filter((item) => typeof item.numeric === "number");
  if (points.length < 2) return `<span class="spark-empty">${points.length ? "只有一期" : "还没有曲线"}</span>`;
  const width = wide ? 520 : 128;
  const height = wide ? 88 : 42;
  const pad = 4;
  const values = points.map((item) => item.numeric);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = pad + (index * (width - pad * 2)) / (values.length - 1);
    const y = height - pad - ((value - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg class="${wide ? "chart" : "spark"}" viewBox="0 0 ${width} ${height}" role="img" aria-label="历史走势">
    <polyline points="${coords.join(" ")}"></polyline>
    <circle cx="${coords.at(-1).split(",")[0]}" cy="${coords.at(-1).split(",")[1]}" r="${wide ? 3 : 2.2}"></circle>
  </svg>`;
}

function cardHtml(card) {
  const tone = card.judgment?.tone || "insufficient";
  const latest = card.latest;
  const search = `${card.name} ${card.short} ${card.description}`.toLowerCase();
  const change = card.change
    ? `<p class="delta ${esc(card.change.direction)}">较上期 ${esc(card.previous.asOfLabel)}：${esc(card.change.display)}</p>`
    : card.previous
      ? `<p class="delta">上期 ${esc(card.previous.asOfLabel)}：${esc(card.previous.display)}</p>`
      : `<p class="delta">没有更早的读数</p>`;
  const review = card.needsReview
    ? `<p class="banner">来源页面有变化，下面的数字还没改。${isStatic() ? "确认或改数需要在可刷新的监测站里做。" : `<button type="button" data-ack="${esc(card.id)}">确认数值不用改</button>`}</p>`
    : "";
  const stale = card.stale ? `<p class="banner bad">最近一次自动核查没有成功。下面仍是上次核实的数值，没有用估计值填补。</p>` : "";
  const value = latest ? esc(latest.display) : "尚无读数";
  const when = latest
    ? `截至 ${esc(latest.asOfLabel)}${latest.periodLabel ? ` · ${esc(latest.periodLabel)}` : ""} · ${esc(latest.origin)}`
    : "等待第一次核实";
  const rows = [...card.history].reverse().map((item) => `<tr>
      <td>${esc(item.asOfLabel)}</td>
      <td>${esc(item.display)}</td>
      <td>${esc(item.origin)}</td>
      <td>${item.sourceUrl ? `<a href="${esc(item.sourceUrl)}" target="_blank" rel="noreferrer">${esc(item.sourceName)}</a>` : esc(item.sourceName)}</td>
    </tr>`).join("");
  return `<article class="card" data-tone="${esc(tone)}" data-stale="${card.stale ? "1" : "0"}" data-review="${card.needsReview ? "1" : "0"}" data-manual="${card.allowManual ? "1" : "0"}" data-search="${esc(search)}">
    <div class="pills">
      <span class="pill">${esc(card.methodLabel)}</span>
      ${card.stale ? `<span class="pill bad">未更新</span>` : ""}
      ${card.needsReview ? `<span class="pill warn">页面有变化</span>` : ""}
    </div>
    <h3>${esc(card.name)}</h3>
    <p class="desc">${esc(card.description)}</p>
    <div class="value-row">
      <p class="value${latest && latest.display.length > 22 ? " long" : ""}">${value}</p>
      ${sparkline(card.history, false)}
    </div>
    <p class="delta">${when}</p>
    ${change}
    <div class="judge">
      <span class="badge ${esc(tone)}">${esc(card.judgment.label)}</span>
      <span>${esc(card.judgment.trend)}</span>
    </div>
    <p class="why">${esc(card.judgment.explanation)}</p>
    <p class="rule"><b>判断规则。</b>${esc(card.ruleText)}</p>
    ${stale}${review}
    <div class="links">
      ${card.sourceUrl ? `<a href="${esc(card.sourceUrl)}" target="_blank" rel="noreferrer">${esc(card.sourceName)}</a>` : `<span>${esc(card.sourceName)}</span>`}
      ${!isStatic() && card.allowManual ? `<button type="button" data-entry="${esc(card.id)}">录入新读数</button>` : isStatic() ? "" : `<span>由分项加总</span>`}
    </div>
    <p class="check">${card.check ? `最近核查 ${esc(card.check.checkedAtLabel)}：${esc(card.check.message)}` : "还没有跑过自动核查。"}</p>
    ${latest?.note ? `<p class="check">备注：${esc(latest.note)}</p>` : ""}
    <details>
      <summary>历史 ${card.history.length} 期</summary>
      ${sparkline(card.history, true)}
      <table>
        <thead><tr><th>日期</th><th>数值</th><th>来源方式</th><th>出处</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="4">还没有读数</td></tr>`}</tbody>
      </table>
    </details>
  </article>`;
}

function paint() {
  const counts = payload.counts;
  const cats = payload.categories.map((category) => `<a href="#cat-${esc(category.id)}">${esc(category.name)}</a>`).join("");
  const sections = payload.categories.map((category) => `<section class="cat" id="cat-${esc(category.id)}">
      <div class="cat-head">
        <h2>${esc(category.name)}</h2>
        <p>看什么：${esc(category.watchFor)}</p>
      </div>
      <div class="grid">${category.indicators.map(cardHtml).join("")}</div>
    </section>`).join("");
  const options = payload.categories.map((category) => {
    const items = category.indicators.filter((item) => item.allowManual);
    if (!items.length) return "";
    return `<optgroup label="${esc(category.name)}">${items.map((item) => `<option value="${esc(item.id)}">${esc(item.name)}</option>`).join("")}</optgroup>`;
  }).join("");
  const finished = payload.lastRefresh?.finished_at
    ? new Date(payload.lastRefresh.finished_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hourCycle: "h23" })
    : "还没有";
  const snapshotLabel = formatSnapshot(payload.snapshotAt);
  const lede = isStatic()
    ? `这是 ${snapshotLabel}（北京时间）生成的离线快照。数字、判断和历史都嵌在这个文件里，打开时不访问网络，也不能刷新或录入。判断写在每张卡片上，供研究参考，不是买卖建议。`
    : "跟踪简报第五节那张表里的十类指标。能从 SEC 和人口普查局读到的会自动更新；其余来源只检查页面有没有变，新数字要人工录入。拉不到的不估计。判断写在每张卡片上，供研究参考，不是买卖建议。";
  app.innerHTML = `<header class="mast">
      <div class="wrap mast-row">
        <div>
          <p class="kicker">观察指标 · 2026-12-10 研究简报${isStatic() ? " · 离线快照" : ""}</p>
          <h1>AI 行业观察指标监测台</h1>
          <p class="lede">${lede}</p>
        </div>
        <div class="seal" aria-hidden="true">观</div>
      </div>
      <div class="wrap toolbar">
        ${isStatic() ? "" : `<button class="primary" id="refresh" type="button">立即刷新</button>`}
        <span class="meta" id="refresh-state">${isStatic() ? `快照时间：${esc(snapshotLabel)}（北京时间） · 此文件不连服务器` : `定时：${esc(payload.schedule)} · 上次完成：${esc(finished)}`}</span>
      </div>
    </header>
    <main class="wrap">
      <section class="summary">
        <div class="counts">
          <div class="count pos"><b>${counts.positive}</b><span>偏积极</span></div>
          <div class="count neu"><b>${counts.neutral}</b><span>中性</span></div>
          <div class="count neg"><b>${counts.negative}</b><span>偏消极</span></div>
          <div class="count"><b>${counts.insufficient}</b><span>数据不足</span></div>
          <div class="count"><b>${counts.stale}</b><span>核查未成功</span></div>
        </div>
        <p>${esc(payload.summary)}</p>
      </section>
      <div class="filters">
        ${["all", "positive", "neutral", "negative", "insufficient", "stale", "review"].map((key) => {
          const label = { all: "全部", positive: "偏积极", neutral: "中性", negative: "偏消极", insufficient: "数据不足", stale: "核查未成功", review: "页面有变化" }[key];
          return `<button type="button" data-filter="${key}" aria-pressed="${filter === key ? "true" : "false"}">${label}</button>`;
        }).join("")}
        <input id="q" type="search" placeholder="搜索指标" aria-label="搜索指标" />
      </div>
      <nav class="jump">${cats}</nav>
      ${sections}
      ${isStatic() ? "" : `<section class="entry" id="entry">
        <h2>录入一条新读数</h2>
        <p class="hint">只用于页面监测和需要人工补数的指标。金额用亿美元，百分比直接填百分数。来源名称必填，这样以后能看出数是谁记的。</p>
        <form class="form" id="entry-form">
          <label class="wide">指标
            <select name="indicatorId" id="indicatorId" required>${options}</select>
          </label>
          <label>日期
            <input name="asOf" type="date" required value="2026-12-10" />
          </label>
          <label>来源名称
            <input name="sourceName" required placeholder="例如 公司新闻稿" />
          </label>
          <label class="wide">来源链接
            <input name="sourceUrl" type="url" placeholder="https://" />
          </label>
          <div class="wide" id="dynamic"></div>
          <label class="wide">备注
            <textarea name="note" placeholder="口径、期间、原文里的限定语"></textarea>
          </label>
          <button class="primary" type="submit">保存读数</button>
          <p id="form-msg" class="hint"></p>
        </form>
      </section>`}
      <p class="foot">${isStatic()
        ? "这是嵌在本文件里的一次快照。监测信号只描述公开读数相对既定规则的方向，不构成任何买卖建议。要换成更新的数，请在监测站里刷新数据库后重新导出。"
        : "监测信号只描述公开读数相对既定规则的方向，不构成任何买卖建议。数据文件在服务器的 data 目录，刷新记录可以追溯。"}</p>
    </main>`;
  bind();
  if (!isStatic()) renderDynamic();
  applyFilter();
}

function selectedIndicator() {
  const picker = document.querySelector("#indicatorId");
  if (!picker) return null;
  const id = picker.value;
  for (const category of payload.categories) {
    const found = category.indicators.find((item) => item.id === id);
    if (found) return found;
  }
  return null;
}

function renderDynamic() {
  const indicator = selectedIndicator();
  const slot = document.querySelector("#dynamic");
  if (!indicator) return;
  const hint = `<p class="hint">${esc(indicator.unitHint)}</p>`;
  if (indicator.input === "number") {
    slot.innerHTML = `<label>${esc(indicator.unit === "yi_usd" ? "金额（亿美元）" : "数值")}<input name="numericValue" type="number" step="any" required /></label>${hint}`;
  } else if (indicator.input === "range") {
    slot.innerHTML = `<div class="form"><label>下沿（亿美元）<input name="low" type="number" step="any" required /></label><label>上沿（亿美元）<input name="high" type="number" step="any" required /></label></div>${hint}`;
  } else if (indicator.input === "year") {
    slot.innerHTML = `<label>积压排到的年份<input name="year" type="number" min="2020" max="2040" required /></label>${hint}`;
  } else if (indicator.input === "status") {
    slot.innerHTML = `<label>状态<select name="status" required><option value="">请选择</option>${indicator.statuses.map((item) => `<option value="${esc(item.id)}">${esc(item.label)}</option>`).join("")}</select></label>${hint}`;
  } else {
    slot.innerHTML = `<label>文字读数<input name="textValue" required /></label>${hint}`;
  }
}

function applyFilter() {
  const q = (document.querySelector("#q")?.value || "").trim().toLowerCase();
  for (const card of document.querySelectorAll(".card")) {
    const toneOk =
      filter === "all" ||
      (filter === "stale" && card.dataset.stale === "1") ||
      (filter === "review" && card.dataset.review === "1") ||
      card.dataset.tone === filter;
    const textOk = !q || card.dataset.search.includes(q);
    card.hidden = !(toneOk && textOk);
  }
  for (const section of document.querySelectorAll("section.cat")) {
    section.hidden = section.querySelectorAll(".card:not([hidden])").length === 0;
  }
}

function bind() {
  const refresh = document.querySelector("#refresh");
  if (refresh) refresh.addEventListener("click", async () => {
    const button = document.querySelector("#refresh");
    const state = document.querySelector("#refresh-state");
    button.disabled = true;
    state.textContent = "正在拉取 SEC、人口普查局和来源页面，可能要一分钟…";
    try {
      const response = await fetch("/api/refresh", { method: "POST" });
      const report = await response.json();
      state.textContent = report.summary || "刷新结束";
      await load();
    } catch (error) {
      state.textContent = error instanceof Error ? error.message : "刷新失败";
      button.disabled = false;
    }
  });
  for (const button of document.querySelectorAll("[data-filter]")) {
    button.addEventListener("click", () => {
      filter = button.dataset.filter;
      for (const item of document.querySelectorAll("[data-filter]")) item.setAttribute("aria-pressed", item === button ? "true" : "false");
      applyFilter();
    });
  }
  document.querySelector("#q").addEventListener("input", applyFilter);
  const indicatorPicker = document.querySelector("#indicatorId");
  if (indicatorPicker) indicatorPicker.addEventListener("change", renderDynamic);
  for (const button of document.querySelectorAll("[data-entry]")) {
    button.addEventListener("click", () => {
      document.querySelector("#indicatorId").value = button.dataset.entry;
      renderDynamic();
      document.querySelector("#entry").scrollIntoView({ behavior: "smooth" });
    });
  }
  for (const button of document.querySelectorAll("[data-ack]")) {
    button.addEventListener("click", async () => {
      await fetch(`/api/indicators/${button.dataset.ack}/ack`, { method: "POST" });
      await load();
    });
  }
  const entryForm = document.querySelector("#entry-form");
  if (entryForm) entryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    if (data.numericValue !== undefined && data.numericValue !== "") data.numericValue = Number(data.numericValue);
    if (data.low !== undefined && data.low !== "") data.low = Number(data.low);
    if (data.high !== undefined && data.high !== "") data.high = Number(data.high);
    if (data.year !== undefined && data.year !== "") data.year = Number(data.year);
    const msg = document.querySelector("#form-msg");
    msg.textContent = "正在保存…";
    const response = await fetch("/api/readings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!result.ok) {
      msg.textContent = result.error || "没有保存";
      return;
    }
    msg.textContent = "已保存。";
    await load();
  });
}

async function load() {
  if (window.__DASHBOARD_SNAPSHOT__) {
    payload = window.__DASHBOARD_SNAPSHOT__;
    paint();
    return;
  }
  const response = await fetch("/api/dashboard");
  if (!response.ok) throw new Error("看板没有读出来");
  payload = await response.json();
  paint();
}

load().catch((error) => {
  app.textContent = error instanceof Error ? error.message : "加载失败";
});
