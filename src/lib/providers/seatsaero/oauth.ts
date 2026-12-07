/**
 * Seats.aero OAuth 2.0 (authorization code + PKCE) for apps approved by Seats.aero.
 * Lets a signed-in MileSky user connect their own Seats.aero account so searches use their quota.
 * Disabled unless: the admin feature flag `seatsAeroOAuth` is on AND client id/secret and the
 * authorize/token URLs (from the Seats.aero developer portal) are configured.
 */
import type { AppConfig } from "@/lib/config";
import type { KVStore } from "@/lib/infra/kv";
import { getJSON, putJSON } from "@/lib/infra/kv";
import { b64url, decryptSecret, encryptSecret, randomToken } from "@/lib/auth/crypto";
import { first, nowIso, run, type DB } from "@/lib/db/util";
import type { SeatsAeroAuth } from "./client";

const PROVIDER = "seats.aero";

export async function buildAuthorizeUrl(config: AppConfig, kv: KVStore, userId: string): Promise<string> {
  const o = config.seatsAero.oauth;
  if (!o) throw new Error("oauth_not_configured");
  const state = randomToken(24);
  const verifier = randomToken(48);
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  await putJSON(kv, `oauth:state:${state}`, { userId, verifier }, 600);
  const url = new URL(o.authorizeUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", o.clientId);
  url.searchParams.set("redirect_uri", `${config.appUrl}/api/v1/oauth/seats-aero/callback`);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

async function tokenRequest(config: AppConfig, fetchImpl: typeof fetch, body: Record<string, string>): Promise<TokenResponse> {
  const o = config.seatsAero.oauth!;
  const res = await fetchImpl(o.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: o.clientId, client_secret: o.clientSecret, ...body }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`oauth_token_${res.status}`);
  const json = (await res.json()) as Partial<TokenResponse>;
  if (typeof json.access_token !== "string") throw new Error("oauth_token_invalid");
  return json as TokenResponse;
}

export async function completeAuthorization(
  config: AppConfig,
  kv: KVStore,
  db: DB,
  fetchImpl: typeof fetch,
  params: { code: string; state: string; userId: string },
) {
  const saved = await getJSON<{ userId: string; verifier: string }>(kv, `oauth:state:${params.state}`);
  await kv.delete(`oauth:state:${params.state}`);
  if (!saved || saved.userId !== params.userId) throw new Error("oauth_state_mismatch");
  const tok = await tokenRequest(config, fetchImpl, {
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: `${config.appUrl}/api/v1/oauth/seats-aero/callback`,
    code_verifier: saved.verifier,
  });
  await storeTokens(config, db, params.userId, tok);
}

async function storeTokens(config: AppConfig, db: DB, userId: string, tok: TokenResponse) {
  const secret = config.sessionSecret;
  if (!secret) throw new Error("SESSION_SECRET required to store OAuth tokens");
  const expires = tok.expires_in ? new Date(Date.now() + tok.expires_in * 1000).toISOString() : null;
  await run(
    db,
    `INSERT INTO oauth_connections (user_id, provider, access_token_enc, refresh_token_enc, expires_at, scope, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, provider) DO UPDATE SET access_token_enc = excluded.access_token_enc,
       refresh_token_enc = COALESCE(excluded.refresh_token_enc, oauth_connections.refresh_token_enc),
       expires_at = excluded.expires_at, scope = excluded.scope`,
    userId,
    PROVIDER,
    await encryptSecret(tok.access_token, secret),
    tok.refresh_token ? await encryptSecret(tok.refresh_token, secret) : null,
    expires,
    tok.scope ?? null,
    nowIso(),
  );
}

/** Returns the user's Seats.aero OAuth auth, refreshing the access token when it is about to expire. */
export async function getUserSeatsAeroAuth(config: AppConfig, db: DB, fetchImpl: typeof fetch, userId: string): Promise<SeatsAeroAuth | null> {
  if (!config.seatsAero.oauth || !config.sessionSecret) return null;
  const row = await first<{ access_token_enc: string; refresh_token_enc: string | null; expires_at: string | null }>(
    db,
    "SELECT access_token_enc, refresh_token_enc, expires_at FROM oauth_connections WHERE user_id = ? AND provider = ?",
    userId,
    PROVIDER,
  );
  if (!row) return null;
  const expiringSoon = row.expires_at !== null && Date.parse(row.expires_at) - Date.now() < 120_000;
  if (expiringSoon && row.refresh_token_enc) {
    try {
      const tok = await tokenRequest(config, fetchImpl, {
        grant_type: "refresh_token",
        refresh_token: await decryptSecret(row.refresh_token_enc, config.sessionSecret),
      });
      await storeTokens(config, db, userId, tok);
      return { kind: "oauth", accessToken: tok.access_token };
    } catch {
      return null;
    }
  }
  if (expiringSoon) return null;
  return { kind: "oauth", accessToken: await decryptSecret(row.access_token_enc, config.sessionSecret) };
}

export async function disconnect(db: DB, userId: string) {
  await run(db, "DELETE FROM oauth_connections WHERE user_id = ? AND provider = ?", userId, PROVIDER);
}

export async function isConnected(db: DB, userId: string) {
  return !!(await first(db, "SELECT 1 AS x FROM oauth_connections WHERE user_id = ? AND provider = ?", userId, PROVIDER));
}
