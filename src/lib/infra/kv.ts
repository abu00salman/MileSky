/**
 * Minimal key-value contract implemented by Cloudflare KV and by an in-memory store
 * (used in unit tests and when no binding is available).
 */
export interface KVStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list?(prefix: string): Promise<string[]>;
}

export function fromKVNamespace(ns: KVNamespace): KVStore {
  return {
    get: (k) => ns.get(k),
    // Cloudflare KV requires expirationTtl >= 60 seconds.
    put: (k, v, o) => ns.put(k, v, o?.expirationTtl ? { expirationTtl: Math.max(60, Math.ceil(o.expirationTtl)) } : undefined),
    delete: (k) => ns.delete(k),
    list: async (prefix) => {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const res = await ns.list({ prefix, cursor });
        keys.push(...res.keys.map((k) => k.name));
        cursor = res.list_complete ? undefined : res.cursor;
      } while (cursor && keys.length < 5000);
      return keys;
    },
  };
}

export class MemoryKV implements KVStore {
  private store = new Map<string, { v: string; exp: number | null }>();
  constructor(private now: () => number = Date.now) {}
  async get(key: string) {
    const e = this.store.get(key);
    if (!e) return null;
    if (e.exp !== null && e.exp <= this.now()) {
      this.store.delete(key);
      return null;
    }
    return e.v;
  }
  async put(key: string, value: string, opts?: { expirationTtl?: number }) {
    this.store.set(key, { v: value, exp: opts?.expirationTtl ? this.now() + opts.expirationTtl * 1000 : null });
  }
  async delete(key: string) {
    this.store.delete(key);
  }
  async list(prefix: string) {
    return [...this.store.keys()].filter((k) => k.startsWith(prefix));
  }
}

export async function getJSON<T>(kv: KVStore, key: string): Promise<T | null> {
  const s = await kv.get(key);
  if (s === null) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

export async function putJSON(kv: KVStore, key: string, value: unknown, ttlSeconds?: number) {
  await kv.put(key, JSON.stringify(value), ttlSeconds ? { expirationTtl: ttlSeconds } : undefined);
}
