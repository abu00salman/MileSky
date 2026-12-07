/** Small helpers over D1. All queries use prepared statements with bound parameters (no string SQL). */
export type DB = D1Database;

export function newId(prefix = ""): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return prefix ? `${prefix}_${id}` : id;
}

export function nowIso(now: Date = new Date()): string {
  return now.toISOString();
}

export async function all<T>(db: DB, sql: string, ...params: unknown[]): Promise<T[]> {
  const res = await db.prepare(sql).bind(...params).all<T>();
  return res.results ?? [];
}

export async function first<T>(db: DB, sql: string, ...params: unknown[]): Promise<T | null> {
  return (await db.prepare(sql).bind(...params).first<T>()) ?? null;
}

export async function run(db: DB, sql: string, ...params: unknown[]): Promise<number> {
  const res = await db.prepare(sql).bind(...params).run();
  return res.meta?.changes ?? 0;
}
