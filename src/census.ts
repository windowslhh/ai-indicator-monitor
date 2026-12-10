import { excelSerialToIso } from "./dates.js";
import { readXlsx } from "./xlsx.js";

export type BtosPoint = {
  asOf: string;
  refStart: string;
  value: number;
  periodId: string;
  question: string;
};

const BTOS_URL = "https://www.census.gov/hfp/btos/downloads/National.xlsx";

export function btosUrl(): string {
  return BTOS_URL;
}

export function parseBtosWorkbook(buffer: Uint8Array): BtosPoint[] {
  const sheets = readXlsx(buffer);
  const estimates = findSheet(sheets, /response estimates/i);
  const dates = findSheet(sheets, /collection and reference/i);
  if (!estimates || !dates) {
    throw new Error("BTOS 工作簿里没有 Response Estimates 或日期表");
  }
  const header = estimates[0] ?? [];
  const questionCol = header.findIndex((cell) => cell === "Question");
  const answerCol = header.findIndex((cell) => cell === "Answer");
  if (questionCol < 0 || answerCol < 0) throw new Error("BTOS 表头里没有 Question / Answer");

  const yesRow = estimates.find((row) => {
    const question = row[questionCol] ?? "";
    const answer = row[answerCol] ?? "";
    return (
      answer === "Yes" &&
      /last two weeks/i.test(question) &&
      /did this business use/i.test(question) &&
      /artificial intelligence|super intelligence/i.test(question) &&
      !/employees/i.test(question)
    );
  });
  if (!yesRow) throw new Error("没有找到全国“过去两周是否使用 AI”且回答为 Yes 的行");

  const dateHeader = dates[0] ?? [];
  const smpdtCol = dateHeader.findIndex((cell) => cell === "Smpdt");
  const refEndCol = dateHeader.findIndex((cell) => /ref end/i.test(cell));
  const refStartCol = dateHeader.findIndex((cell) => /reference period start/i.test(cell));
  if (smpdtCol < 0 || refEndCol < 0) throw new Error("BTOS 日期表缺少 Smpdt 或 Ref End");
  const refByPeriod = new Map<string, { start: string; end: string }>();
  for (const row of dates.slice(1)) {
    const period = row[smpdtCol];
    const endSerial = Number(row[refEndCol]);
    const startSerial = Number(row[refStartCol] ?? "");
    if (!period || !Number.isFinite(endSerial)) continue;
    refByPeriod.set(period, {
      start: Number.isFinite(startSerial) ? excelSerialToIso(startSerial) : "",
      end: excelSerialToIso(endSerial),
    });
  }

  const points: BtosPoint[] = [];
  for (let col = answerCol + 1; col < header.length; col++) {
    const periodId = header[col] ?? "";
    if (!/^\d{6}$/.test(periodId)) continue;
    const raw = yesRow[col] ?? "";
    if (!raw.endsWith("%")) continue;
    const value = Number(raw.slice(0, -1));
    if (!Number.isFinite(value)) continue;
    const ref = refByPeriod.get(periodId);
    if (!ref?.end) continue;
    points.push({
      asOf: ref.end,
      refStart: ref.start,
      value,
      periodId,
      question: yesRow[questionCol] ?? "",
    });
  }
  points.sort((a, b) => a.asOf.localeCompare(b.asOf));
  return points.filter((point) => point.asOf >= "2025-01-01");
}

function findSheet(sheets: Map<string, string[][]>, pattern: RegExp): string[][] | undefined {
  for (const [name, rows] of sheets) {
    if (pattern.test(name)) return rows;
  }
  return undefined;
}
