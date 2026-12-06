import { tmpdir } from "node:os";
import path from "node:path";
import type { Env } from "../worker/env";
import { seedDemoData } from "../worker/seed";
import { SCHEMA_SQL } from "./_schema";

type SqlBind = string | number | bigint | Uint8Array | null;

type NodeStatement = {
  get: (...args: SqlBind[]) => Record<string, unknown> | undefined;
  all: (...args: SqlBind[]) => Record<string, unknown>[];
  run: (...args: SqlBind[]) => { changes?: number | bigint; lastInsertRowid?: number | bigint };
};

type NodeDatabase = {
  exec: (sql: string) => void;
  prepare: (sql: string) => NodeStatement;
};

type BoundStatement = {
  _sql: string;
  _args: SqlBind[];
  _runSync: () => { results: unknown[]; success: true; meta: Record<string, unknown> };
  bind: (...values: unknown[]) => D1PreparedStatement;
  first: <T = unknown>(colName?: string) => Promise<T | null>;
  run: <T = Record<string, unknown>>() => Promise<D1Result<T>>;
  all: <T = Record<string, unknown>>() => Promise<D1Result<T>>;
  raw: <T = unknown[]>(options?: { columnNames?: boolean }) => Promise<T[]>;
};

function normalizeBind(value: unknown): SqlBind {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" || typeof value === "bigint" || value instanceof Uint8Array) return value;
  return String(value);
}

function createD1Adapter(sqlite: NodeDatabase): D1Database {
  const makePrepared = (sql: string, args: SqlBind[] = []): BoundStatement => {
    const runSync = () => {
      const trimmed = sql.trimStart().toUpperCase();
      const stmt = sqlite.prepare(sql);
      if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH") || trimmed.startsWith("PRAGMA")) {
        const rows = stmt.all(...args).map((r) => ({ ...r }));
        return {
          results: rows,
          success: true as const,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        };
      }
      const info = stmt.run(...args);
      const changes = Number(info.changes ?? 0);
      return {
        results: [],
        success: true as const,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: changes,
          last_row_id: Number(info.lastInsertRowid ?? 0),
          changed_db: changes > 0,
          changes,
        },
      };
    };

    const self: BoundStatement = {
      _sql: sql,
      _args: args,
      _runSync: runSync,
      bind(...values: unknown[]) {
        return makePrepared(sql, values.map(normalizeBind)) as unknown as D1PreparedStatement;
      },
      async first<T = unknown>(colName?: string): Promise<T | null> {
        const row = sqlite.prepare(sql).get(...args);
        if (!row) return null;
        if (colName !== undefined) return (row[colName] ?? null) as T | null;
        return { ...row } as T;
      },
      async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        return runSync() as unknown as D1Result<T>;
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const rows = sqlite.prepare(sql).all(...args).map((r) => ({ ...r }) as T);
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
            last_row_id: 0,
            changed_db: false,
            changes: 0,
          },
        } as D1Result<T>;
      },
      async raw<T = unknown[]>(): Promise<T[]> {
        const rows = sqlite.prepare(sql).all(...args);
        return rows.map((r) => Object.values(r) as T);
      },
    };
    return self;
  };

  return {
    prepare(sql: string) {
      return makePrepared(sql) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((stmt) => (stmt as unknown as BoundStatement)._runSync() as unknown as D1Result<T>);
        sqlite.exec("COMMIT");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
  } as D1Database;
}

let cachedEnvPromise: Promise<Env> | null = null;

/**
 * Returns a Worker-compatible Env backed by Node's built-in SQLite in /tmp.
 * Initializes the schema and demo dataset once per warm serverless instance.
 */
export function getServerlessEnv(): Promise<Env> {
  if (cachedEnvPromise) return cachedEnvPromise;
  cachedEnvPromise = (async () => {
    const sqliteModule = await import("node:sqlite");
    const dbPath = process.env.CITYCARE_SQLITE_PATH || path.join(tmpdir(), "citycare.sqlite");
    const sqlite = new sqliteModule.DatabaseSync(dbPath) as unknown as NodeDatabase;
    sqlite.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    sqlite.exec(SCHEMA_SQL);

    const env: Env = {
      DB: createD1Adapter(sqlite),
      ENVIRONMENT: process.env.ENVIRONMENT ?? (process.env.VERCEL ? "production" : "development"),
      DEMO_MODE: process.env.DEMO_MODE ?? "true",
      ALLOW_DEMO_SEED: process.env.ALLOW_DEMO_SEED ?? "true",
      SEED_TOKEN: process.env.SEED_TOKEN,
      MAINTENANCE_TOKEN: process.env.MAINTENANCE_TOKEN,
      AUDIT_RETENTION_DAYS: process.env.AUDIT_RETENTION_DAYS,
      AI_PROVIDER: process.env.AI_PROVIDER,
      AI_API_KEY: process.env.AI_API_KEY,
    };

    if (env.ALLOW_DEMO_SEED !== "false") {
      await seedDemoData(env);
    }

    return env;
  })().catch((err) => {
    cachedEnvPromise = null;
    throw err;
  });

  return cachedEnvPromise;
}
