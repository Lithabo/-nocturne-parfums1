import pg from 'pg';
pg.types.setTypeParser(1082, v => v); // keep dates as plain YYYY-MM-DD
pg.types.setTypeParser(20, Number);
let pool: pg.Pool | undefined;
const get = () => (pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, idleTimeoutMillis: 10_000 }));
export type Q = <T = Record<string, any>>(sql: string, args?: unknown[]) => Promise<T[]>;
async function run<T>(scope: string, store: string, fn: (q: Q) => Promise<T>) {
  const c = await get().connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.scope', $1, true), set_config('app.store', $2, true)", [scope, store]);
    const out = await fn(async (sql, args) => (await c.query(sql, args)).rows as any);
    await c.query('COMMIT');
    return out;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}
/** One shop's rows only: the database itself hides every other shop. */
export const forStore = <T>(store: string, fn: (q: Q) => Promise<T>) => run('one', store, fn);
/** Every shop. Only for the storefront, signing in, payments and the control page. */
export const forAll = <T>(fn: (q: Q) => Promise<T>) => run('all', '', fn);
export const closeDb = () => pool?.end();
