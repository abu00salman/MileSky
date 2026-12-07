import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";

// Incremental cache in KV (NEXT_INC_CACHE_KV). Pages are mostly static or dynamic API-driven,
// so ISR usage is light; KV avoids requiring an R2 bucket for the first deploy.
export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
});
