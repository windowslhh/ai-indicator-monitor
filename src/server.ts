import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import cron from "node-cron";
import { ackReview, latestChecks, openDb, syncSeeds } from "./db.js";
import { buildDashboard } from "./dashboard.js";
import { saveManual, type ManualBody } from "./manual.js";
import { runRefresh } from "./refresh.js";

const db = openDb();
syncSeeds(db);

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 8787);
const publicDir = path.resolve(process.cwd(), "public");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

const expr = process.env.REFRESH_CRON || "30 7 * * *";
const timezone = process.env.REFRESH_TZ || "Asia/Shanghai";
if (cron.validate(expr)) {
  cron.schedule(expr, () => {
    console.log(`[cron] 开始定时刷新 ${expr} ${timezone}`);
    void runRefresh(db);
  }, { timezone });
  console.log(`[cron] 已排定 ${expr}（${timezone}）`);
} else {
  console.error(`[cron] 表达式无效：${expr}`);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/api/dashboard") {
      return sendJson(res, 200, buildDashboard(db));
    }
    if (req.method === "GET" && url.pathname === "/api/health") {
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/refresh") {
      const report = await runRefresh(db);
      return sendJson(res, report.ok ? 200 : 502, report);
    }
    if (req.method === "POST" && url.pathname === "/api/readings") {
      const body = await readJson(req);
      const saved = saveManual(db, body as ManualBody);
      return sendJson(res, saved.ok ? 200 : 400, saved);
    }
    const ack = /^\/api\/indicators\/([a-z0-9_]+)\/ack$/.exec(url.pathname);
    if (req.method === "POST" && ack) {
      const check = latestChecks(db).get(ack[1]!);
      if (!check?.content_hash) return sendJson(res, 400, { ok: false, error: "没有可确认的页面变化。" });
      ackReview(db, ack[1]!, check.content_hash);
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "GET") return sendFile(res, url.pathname);
    sendJson(res, 404, { ok: false, error: "没有这个地址。" });
  } catch (error) {
    sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : "服务器错误" });
  }
});

server.listen(port, host, () => {
  console.log(`监测台 http://${host}:${port}`);
});

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function sendFile(res: http.ServerResponse, pathname: string): void {
  const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const file = path.resolve(publicDir, rel);
  if (!file.startsWith(publicDir + path.sep) && file !== publicDir) {
    sendJson(res, 403, { ok: false, error: "拒绝。" });
    return;
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    sendJson(res, 404, { ok: false, error: "没有这个文件。" });
    return;
  }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 100_000) throw new Error("请求太大。");
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

