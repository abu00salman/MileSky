/**
 * Request-scoped application context built from Cloudflare bindings.
 * Route handlers and server components call getAppContext(); tests call buildContext() with fakes.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { loadConfig, type AppConfig } from "@/lib/config";
import { fromKVNamespace, MemoryKV, type KVStore } from "@/lib/infra/kv";
import type { DB } from "@/lib/db/util";

export interface AppContext {
  config: AppConfig;
  db: DB | null;
  kv: KVStore;
  radarQueue: Queue<unknown> | null;
  fetch: typeof fetch;
  now: () => Date;
  waitUntil: (p: Promise<unknown>) => void;
}

const fallbackKV = new MemoryKV();

export function buildContext(
  env: Partial<CloudflareEnv>,
  opts: { waitUntil?: (p: Promise<unknown>) => void; kv?: KVStore; fetch?: typeof fetch; now?: () => Date } = {},
): AppContext {
  return {
    config: loadConfig(env),
    db: env.DB ?? null,
    kv: opts.kv ?? (env.CACHE ? fromKVNamespace(env.CACHE) : fallbackKV),
    radarQueue: (env.RADAR_QUEUE as Queue<unknown> | undefined) ?? null,
    fetch: opts.fetch ?? ((input, init) => fetch(input, init)),
    now: opts.now ?? (() => new Date()),
    waitUntil:
      opts.waitUntil ??
      ((p) => {
        p.catch(() => {});
      }),
  };
}

export async function getAppContext(): Promise<AppContext> {
  try {
    const { env, ctx } = await getCloudflareContext({ async: true });
    return buildContext(env, { waitUntil: (p) => ctx.waitUntil(p) });
  } catch {
    // Outside the Workers runtime (e.g. `next build` prerender): use process.env + memory KV.
    return buildContext(process.env as unknown as Partial<CloudflareEnv>);
  }
}

export function requireDb(ctx: AppContext): DB {
  if (!ctx.db) throw new Error("D1 binding DB is not configured");
  return ctx.db;
}
