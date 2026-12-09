#!/usr/bin/env node
// Creates (or finds) the Cloudflare resources MileSky needs and writes their ids into wrangler.jsonc.
// Idempotent: safe to run on every deploy. Used by .github/workflows/deploy-workers-dev.yml.
//
// Needs CLOUDFLARE_API_TOKEN (API Token with Workers Scripts, Workers KV, D1 and Queues edit, and Account Settings read).
// CLOUDFLARE_ACCOUNT_ID is optional when the token can see exactly one account.
// Writes CLOUDFLARE_ACCOUNT_ID and APP_URL to $GITHUB_ENV when running in GitHub Actions.

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const API = "https://api.cloudflare.com/client/v4";
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) fail("CLOUDFLARE_API_TOKEN is not set.");

const D1_NAME = "milesky-db";
const KV = [
  { binding: "CACHE", title: "milesky-cache" },
  { binding: "NEXT_INC_CACHE_KV", title: "milesky-next-cache" },
];
const QUEUES = ["milesky-radar", "milesky-radar-dlq"];
const WORKER = "milesky";

function fail(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

async function cf(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const errs = (body.errors ?? []).map((e) => `${e.code}: ${e.message}`).join("; ");
    throw new Error(`${init.method ?? "GET"} ${path} → ${res.status} ${errs}`);
  }
  return body;
}

async function main() {
  const verify = await cf("/user/tokens/verify").catch((e) => fail(`Token check failed (${e.message}). Use an API Token, not the Global API Key.`));
  console.log(`✔ token ${verify.result?.status ?? "ok"}`);

  let account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!account) {
    const { result } = await cf("/accounts?per_page=50");
    if (result.length !== 1) fail(`The token can see ${result.length} accounts; set the CLOUDFLARE_ACCOUNT_ID secret.`);
    account = result[0].id;
  }
  console.log("✔ account found");
  const A = `/accounts/${account}`;

  // D1
  const d1List = await cf(`${A}/d1/database?name=${D1_NAME}&per_page=100`);
  let d1 = d1List.result.find((d) => d.name === D1_NAME);
  if (!d1) d1 = (await cf(`${A}/d1/database`, { method: "POST", body: JSON.stringify({ name: D1_NAME }) })).result;
  console.log(`✔ D1 ${D1_NAME}`);

  // KV
  const kvList = (await cf(`${A}/storage/kv/namespaces?per_page=100`)).result;
  const kvIds = {};
  for (const { binding, title } of KV) {
    let ns = kvList.find((n) => n.title === title);
    if (!ns) ns = (await cf(`${A}/storage/kv/namespaces`, { method: "POST", body: JSON.stringify({ title }) })).result;
    kvIds[binding] = ns.id;
    console.log(`✔ KV ${title}`);
  }

  // Queues
  const qList = (await cf(`${A}/queues?per_page=100`)).result ?? [];
  for (const name of QUEUES) {
    if (!qList.some((q) => q.queue_name === name)) await cf(`${A}/queues`, { method: "POST", body: JSON.stringify({ queue_name: name }) });
    console.log(`✔ queue ${name}`);
  }

  // workers.dev subdomain
  const sub = await cf(`${A}/workers/subdomain`).catch(() => null);
  const subdomain = sub?.result?.subdomain;
  if (!subdomain) fail("This account has no workers.dev subdomain yet. Open Workers & Pages in the Cloudflare dashboard once to choose one, then re-run.");
  const appUrl = `https://${WORKER}.${subdomain}.workers.dev`;
  console.log(`✔ URL ${appUrl}`);

  // Patch wrangler.jsonc (CI working copy only)
  let cfg = readFileSync("wrangler.jsonc", "utf8");
  cfg = cfg.replace(/("database_id":\s*")[^"]*(")/, `$1${d1.uuid}$2`);
  for (const [binding, id] of Object.entries(kvIds)) {
    cfg = cfg.replace(new RegExp(`("binding":\\s*"${binding}",\\s*"id":\\s*")[^"]*(")`), `$1${id}$2`);
  }
  if (!process.env.KEEP_APP_URL) cfg = cfg.replace(/("APP_URL":\s*")[^"]*(")/, `$1${appUrl}$2`);
  writeFileSync("wrangler.jsonc", cfg);
  if (cfg.includes("00000000-0000-0000-0000-000000000000") || /"id":\s*"0{31}[12]"/.test(cfg)) fail("wrangler.jsonc still has placeholder ids.");
  console.log("✔ wrangler.jsonc updated");

  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, `CLOUDFLARE_ACCOUNT_ID=${account}\nAPP_URL=${appUrl}\n`);
}

main().catch((e) => fail(e.message));
