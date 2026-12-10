export function userAgent(): string {
  return process.env.SEC_USER_AGENT || "ai-indicator-monitor/1.0 (local research dashboard; contact=monitor@localhost)";
}

export async function fetchBuffer(url: string, timeoutMs = 60_000): Promise<{ status: number; body: Uint8Array; url: string }> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": userAgent(),
      Accept: "*/*",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = new Uint8Array(await response.arrayBuffer());
  return { status: response.status, body, url: response.url };
}

export async function fetchText(url: string, timeoutMs = 25_000): Promise<{ status: number; text: string; url: string }> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": userAgent(),
      Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  return { status: response.status, text: text.slice(0, 1_500_000), url: response.url };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
