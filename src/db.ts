import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { indicators, seeds, type Indicator, type Seed } from "./catalog.js";
import { formatByUnit } from "./format.js";

export type ReadingRow = {
  id: number;
  indicator_id: string;
  as_of: string;
  period_label: string;
  numeric_value: number | null;
  display_value: string;
  note: string;
  source_name: string;
  source_url: string;
  method: string;
  extra_json: string;
  created_at: string;
};

export type CheckRow = {
  id: number;
  indicator_id: string;
  checked_at: string;
  ok: number;
  status: string;
  message: string;
  content_hash: string | null;
};

export type RunRow = {
  id: number;
  started_at: string;
  finished_at: string | null;
  ok: number | null;
  summary: string;
};

export function dataDir(): string {
  return path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
}

export function openDb(dir = dataDir()): DatabaseSync {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "monitor.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY,
      indicator_id TEXT NOT NULL,
      as_of TEXT NOT NULL,
      period_label TEXT NOT NULL DEFAULT '',
      numeric_value REAL,
      display_value TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      source_name TEXT NOT NULL,
      source_url TEXT NOT NULL DEFAULT '',
      method TEXT NOT NULL,
      extra_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      UNIQUE (indicator_id, as_of, method, source_name)
    );
    CREATE TABLE IF NOT EXISTS checks (
      id INTEGER PRIMARY KEY,
      indicator_id TEXT NOT NULL,
      checked_at TEXT NOT NULL,
      ok INTEGER NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      content_hash TEXT
    );
    CREATE INDEX IF NOT EXISTS checks_indicator ON checks (indicator_id, id DESC);
    CREATE TABLE IF NOT EXISTS review_acks (
      indicator_id TEXT PRIMARY KEY,
      acked_at TEXT NOT NULL,
      content_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS refresh_runs (
      id INTEGER PRIMARY KEY,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      ok INTEGER,
      summary TEXT NOT NULL DEFAULT ''
    );
  `);
  return db;
}

export type ReadingInput = {
  indicatorId: string;
  asOf: string;
  periodLabel?: string;
  numericValue: number | null;
  displayValue: string;
  note?: string;
  sourceName: string;
  sourceUrl?: string;
  method: "seed" | "auto" | "manual";
  extra?: Record<string, unknown>;
};

export function upsertReading(db: DatabaseSync, input: ReadingInput): void {
  db.prepare(
    `INSERT INTO readings (
      indicator_id, as_of, period_label, numeric_value, display_value, note,
      source_name, source_url, method, extra_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(indicator_id, as_of, method, source_name) DO UPDATE SET
      period_label = excluded.period_label,
      numeric_value = excluded.numeric_value,
      display_value = excluded.display_value,
      note = excluded.note,
      source_url = excluded.source_url,
      extra_json = excluded.extra_json`,
  ).run(
    input.indicatorId,
    input.asOf,
    input.periodLabel ?? "",
    input.numericValue,
    input.displayValue,
    input.note ?? "",
    input.sourceName,
    input.sourceUrl ?? "",
    input.method,
    JSON.stringify(input.extra ?? {}),
    new Date().toISOString(),
  );
}

export function seedDisplay(indicator: Indicator, seed: Seed): string {
  if (seed.displayValue) return seed.displayValue;
  if (seed.numericValue === null) return "—";
  return formatByUnit(indicator.unit, seed.numericValue, indicator.countSuffix ?? "");
}

export function syncSeeds(db: DatabaseSync): void {
  const wanted = new Set(seeds.map((seed) => `${seed.indicatorId}|${seed.asOf}|${seed.sourceName}`));
  const existing = db
    .prepare(`SELECT id, indicator_id, as_of, source_name FROM readings WHERE method = 'seed'`)
    .all() as { id: number; indicator_id: string; as_of: string; source_name: string }[];
  const remove = db.prepare(`DELETE FROM readings WHERE id = ?`);
  for (const row of existing) {
    if (!wanted.has(`${row.indicator_id}|${row.as_of}|${row.source_name}`)) remove.run(row.id);
  }
  for (const seed of seeds) {
    const indicator = indicators.find((item) => item.id === seed.indicatorId);
    if (!indicator) continue;
    upsertReading(db, {
      indicatorId: seed.indicatorId,
      asOf: seed.asOf,
      periodLabel: seed.periodLabel,
      numericValue: seed.numericValue,
      displayValue: seedDisplay(indicator, seed),
      note: seed.note,
      sourceName: seed.sourceName,
      sourceUrl: seed.sourceUrl,
      method: "seed",
      extra: seed.extra,
    });
  }
}

export function replaceAuto(db: DatabaseSync, indicatorId: string, sourceName: string, rows: ReadingInput[]): void {
  const keep = new Set(rows.map((row) => row.asOf));
  const existing = db
    .prepare(`SELECT id, as_of FROM readings WHERE indicator_id = ? AND method = 'auto' AND source_name = ?`)
    .all(indicatorId, sourceName) as { id: number; as_of: string }[];
  const remove = db.prepare(`DELETE FROM readings WHERE id = ?`);
  for (const row of existing) {
    if (!keep.has(row.as_of)) remove.run(row.id);
  }
  for (const row of rows) upsertReading(db, row);
}

export function insertCheck(
  db: DatabaseSync,
  input: { indicatorId: string; ok: boolean; status: string; message: string; contentHash?: string | null },
): void {
  db.prepare(
    `INSERT INTO checks (indicator_id, checked_at, ok, status, message, content_hash) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(input.indicatorId, new Date().toISOString(), input.ok ? 1 : 0, input.status, input.message, input.contentHash ?? null);
}

export function readingsFor(db: DatabaseSync, indicatorId: string): ReadingRow[] {
  return db.prepare(`SELECT * FROM readings WHERE indicator_id = ?`).all(indicatorId) as ReadingRow[];
}

export function allReadings(db: DatabaseSync): ReadingRow[] {
  return db.prepare(`SELECT * FROM readings`).all() as ReadingRow[];
}

export function latestChecks(db: DatabaseSync): Map<string, CheckRow> {
  const rows = db
    .prepare(`SELECT * FROM checks WHERE id IN (SELECT MAX(id) FROM checks GROUP BY indicator_id)`)
    .all() as CheckRow[];
  return new Map(rows.map((row) => [row.indicator_id, row]));
}

export function ackReview(db: DatabaseSync, indicatorId: string, contentHash: string): void {
  db.prepare(
    `INSERT INTO review_acks (indicator_id, acked_at, content_hash) VALUES (?, ?, ?)
     ON CONFLICT(indicator_id) DO UPDATE SET acked_at = excluded.acked_at, content_hash = excluded.content_hash`,
  ).run(indicatorId, new Date().toISOString(), contentHash);
}

export function reviewAcks(db: DatabaseSync): Map<string, { content_hash: string }> {
  const rows = db.prepare(`SELECT indicator_id, content_hash FROM review_acks`).all() as {
    indicator_id: string;
    content_hash: string;
  }[];
  return new Map(rows.map((row) => [row.indicator_id, { content_hash: row.content_hash }]));
}

export function startRun(db: DatabaseSync): number {
  const result = db.prepare(`INSERT INTO refresh_runs (started_at, summary) VALUES (?, '')`).run(new Date().toISOString());
  return Number(result.lastInsertRowid);
}

export function finishRun(db: DatabaseSync, id: number, ok: boolean, summary: string): void {
  db.prepare(`UPDATE refresh_runs SET finished_at = ?, ok = ?, summary = ? WHERE id = ?`).run(
    new Date().toISOString(),
    ok ? 1 : 0,
    summary,
    id,
  );
}

export function lastRun(db: DatabaseSync): RunRow | null {
  const row = db.prepare(`SELECT * FROM refresh_runs ORDER BY id DESC LIMIT 1`).get() as RunRow | undefined;
  return row ?? null;
}

/** Fold the write-ahead log into the database file so a copy is a complete backup. */
export function closeDb(db: DatabaseSync, dir = dataDir()): void {
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  db.close();
  for (const suffix of ["-wal", "-shm"]) {
    fs.rmSync(path.join(dir, `monitor.db${suffix}`), { force: true });
  }
}
