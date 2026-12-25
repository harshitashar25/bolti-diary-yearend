// Postgres in production (DATABASE_URL); embedded PGlite for tests and local development.
import path from "node:path";
import { MIGRATIONS } from "./migrations";

export interface Q {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Db extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

async function connectPg(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 8000 });
  pool.on("error", () => console.error(JSON.stringify({ event: "db_idle_client_error" })));
  return {
    query: (t, p) => pool.query(t, p) as never,
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await fn({ query: (t, p) => c.query(t, p) as never });
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch(() => undefined);
        throw e;
      } finally {
        c.release();
      }
    },
    close: () => pool.end(),
  };
}

async function connectLite(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = new PGlite(dir);
  // PGlite's query() takes one statement; exec() takes many. Migrations have no parameters.
  const wrap = (c: Pick<typeof lite, "query" | "exec">): Q => ({
    query: async (t, p) => (p ? await c.query(t, p) : ((await c.exec(t)).at(-1) ?? { rows: [] })) as never,
  });
  return { ...wrap(lite), tx: (fn) => lite.transaction((t) => fn(wrap(t))) as never, close: () => lite.close() };
}

export async function migrate(db: Db) {
  await db.tx(async (q) => {
    await q.query("select pg_advisory_xact_lock(7241)"); // two instances booting at once
    await q.query("create table if not exists _migrations (id text primary key, at timestamptz default now())");
    const done = new Set((await q.query<{ id: string }>("select id from _migrations")).rows.map((r) => r.id));
    for (const m of MIGRATIONS) {
      if (done.has(m.id)) continue;
      await q.query(m.sql);
      await q.query("insert into _migrations(id) values ($1)", [m.id]);
    }
  });
}

const g = globalThis as unknown as { __boltiDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!g.__boltiDb) {
    g.__boltiDb = (async () => {
      const url = process.env.DATABASE_URL?.trim();
      if (!url && process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is required");
      const db = url
        ? await connectPg(url)
        : await connectLite(process.env.VITEST ? undefined : path.join(process.cwd(), ".data"));
      await migrate(db);
      return db;
    })();
    g.__boltiDb.catch(() => (g.__boltiDb = undefined)); // retry on the next request
  }
  return g.__boltiDb;
}
