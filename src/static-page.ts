export type StaticPayload = {
  static: true;
  snapshotAt: string;
  [key: string]: unknown;
};

/** Embed JSON in a script tag without letting the payload close the tag. */
export function embedJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderStaticHtml(payload: StaticPayload, css: string, js: string): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>AI 行业观察指标监测台（离线快照）</title>
    <style>
${css}
    </style>
  </head>
  <body>
    <div id="app">正在读取指标…</div>
    <script>window.__DASHBOARD_SNAPSHOT__ = ${embedJson(payload)};</script>
    <script>
${js}
    </script>
  </body>
</html>
`;
}
