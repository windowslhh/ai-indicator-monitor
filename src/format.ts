export function trimNum(n: number, maxDecimals: number): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0,
  });
}

/** `yi` is 亿美元. 10,000 亿美元 = 1 万亿美元. */
export function formatYiUsd(yi: number): string {
  if (!Number.isFinite(yi)) return "—";
  const sign = yi < 0 ? "-" : "";
  const abs = Math.abs(yi);
  if (abs >= 10_000) return `${sign}${trimNum(abs / 10_000, 3)} 万亿美元`;
  return `${sign}${trimNum(abs, 2)} 亿美元`;
}

export function formatByUnit(unit: string, value: number, suffix = ""): string {
  if (!Number.isFinite(value)) return "—";
  switch (unit) {
    case "yi_usd":
      return formatYiUsd(value);
    case "percent":
      return `${trimNum(value, 1)}%`;
    case "bp":
      return `${value > 0 ? "+" : ""}${trimNum(value, 0)} 个基点`;
    case "months":
      return `${trimNum(value, 1)} 个月`;
    case "gw":
      return `${trimNum(value, 1)} GW`;
    case "count":
      return `${trimNum(value, 0)}${suffix}`;
    default:
      return trimNum(value, 2);
  }
}

export type ChangeDirection = "up" | "down" | "flat";

export function formatChange(
  unit: string,
  current: number,
  previous: number,
  suffix = "",
): { display: string; direction: ChangeDirection } {
  const delta = current - previous;
  const direction: ChangeDirection =
    Math.abs(delta) < 1e-9 ? "flat" : delta > 0 ? "up" : "down";
  const signed = `${delta > 0 ? "+" : ""}${delta < 0 ? "" : ""}`;
  if (unit === "yi_usd") {
    const pct = previous !== 0 ? (delta / Math.abs(previous)) * 100 : null;
    const pctText =
      pct === null ? "" : `（${pct > 0 ? "+" : ""}${trimNum(pct, 1)}%）`;
    return { display: `${delta > 0 ? "+" : ""}${formatYiUsd(delta)}${pctText}`, direction };
  }
  if (unit === "percent") {
    return { display: `${delta > 0 ? "+" : ""}${trimNum(delta, 1)} 个百分点`, direction };
  }
  if (unit === "bp") {
    return { display: `${delta > 0 ? "+" : ""}${trimNum(delta, 0)} 个基点`, direction };
  }
  if (unit === "count") {
    return { display: `${delta > 0 ? "+" : ""}${trimNum(delta, 0)}${suffix}`, direction };
  }
  return {
    display: `${signed}${trimNum(delta, 1)}${unit === "months" ? " 个月" : unit === "gw" ? " GW" : ""}`,
    direction,
  };
}

export function dollarsToYi(dollars: number): number {
  return Math.round((dollars / 1e8) * 100) / 100;
}
