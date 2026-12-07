/**
 * Custom Cloudflare Worker entry. Delegates HTTP to the OpenNext-generated handler and adds:
 *  - scheduled(): Cron Triggers (radar dispatch every 30 min, daily maintenance)
 *  - queue(): radar watch checks from the milesky-radar queue
 * Build with `opennextjs-cloudflare build` first (it generates .open-next/worker.js).
 */
// @ts-expect-error generated at build time by OpenNext
import { default as handler } from "./.open-next/worker.js";
import { buildContext } from "./src/lib/context";
import { handleRadarJob, runDailyMaintenance, runRadarTick } from "./src/lib/jobs/maintenance";
import { log } from "./src/lib/infra/log";
import type { RadarJob } from "./src/lib/radar/types";

export default {
  fetch: handler.fetch,

  async scheduled(controller: ScheduledController, env: CloudflareEnv, ctx: ExecutionContext) {
    const app = buildContext(env, { waitUntil: (p) => ctx.waitUntil(p) });
    try {
      if (controller.cron === "17 3 * * *") {
        log.info("cron_daily", await runDailyMaintenance(app));
      } else {
        log.info("cron_radar", await runRadarTick(app));
      }
    } catch (err) {
      log.error("cron_failed", { cron: controller.cron, err });
      throw err;
    }
  },

  async queue(batch: MessageBatch<RadarJob>, env: CloudflareEnv, ctx: ExecutionContext) {
    const app = buildContext(env, { waitUntil: (p) => ctx.waitUntil(p) });
    for (const msg of batch.messages) {
      try {
        await handleRadarJob(app, msg.body);
        msg.ack();
      } catch (err) {
        log.error("queue_job_failed", { id: msg.id, attempts: msg.attempts, err });
        msg.retry({ delaySeconds: Math.min(900, 30 * 2 ** msg.attempts) });
      }
    }
  },
} satisfies ExportedHandler<CloudflareEnv, RadarJob>;

// Durable Object classes used by OpenNext features (re-exported when present).
// @ts-expect-error generated at build time by OpenNext
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
