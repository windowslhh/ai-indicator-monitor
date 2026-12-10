import { strFromU8, unzipSync } from "fflate";

export function readXlsx(buffer: Uint8Array): Map<string, string[][]> {
  const files = unzipSync(buffer);
  const workbook = strFromU8(files["xl/workbook.xml"] ?? new Uint8Array());
  const rels = strFromU8(files["xl/_rels/workbook.xml.rels"] ?? new Uint8Array());
  const targets = new Map<string, string>();
  for (const match of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const attrs = match[1] ?? "";
    const id = /Id="([^"]+)"/.exec(attrs)?.[1];
    const rawTarget = /Target="([^"]+)"/.exec(attrs)?.[1];
    if (!id || !rawTarget) continue;
    const target = rawTarget.startsWith("/") ? rawTarget.slice(1) : `xl/${rawTarget}`;
    targets.set(id, target.replace(/^xl\/\.\.\//, ""));
  }
  const sheets = new Map<string, string[][]>();
  for (const match of workbook.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const attrs = match[1] ?? "";
    const name = /name="([^"]+)"/.exec(attrs)?.[1];
    const id = /r:id="([^"]+)"/.exec(attrs)?.[1];
    if (!name || !id) continue;
    const sheetPath = targets.get(id);
    if (!sheetPath || !files[sheetPath]) continue;
    sheets.set(name, parseSheet(strFromU8(files[sheetPath])));
  }
  return sheets;
}

function parseSheet(xml: string): string[][] {
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = new Map<number, string>();
    let max = 0;
    for (const cell of row[1]!.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cell[1] ?? "";
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!ref) continue;
      const index = columnIndex(ref);
      max = Math.max(max, index);
      cells.set(index, cellValue(attrs, cell[2] ?? ""));
    }
    const line: string[] = [];
    for (let i = 1; i <= max; i++) line.push(cells.get(i) ?? "");
    rows.push(line);
  }
  return rows;
}

function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function cellValue(attrs: string, inner: string): string {
  if (/t="inlineStr"/.test(attrs)) {
    return [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1] ?? "")).join("");
  }
  const value = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? "";
  return decodeXml(value);
}

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}
