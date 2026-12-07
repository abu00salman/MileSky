/**
 * Route handler wrapper: auth resolution, CSRF (Origin + per-session token), rate limiting,
 * JSON body validation with size limits, and uniform error responses.
 */
import type { z } from "zod";
import { getAppContext, type AppContext } from "@/lib/context";
import { getSessionUser, readCookie, SESSION_COOKIE, type SessionUser } from "@/lib/auth/session";
import { timingSafeEqual } from "@/lib/auth/crypto";
import { loadSettings, type RuntimeSettings } from "@/lib/settings";
import { log } from "@/lib/infra/log";
import { checkRateLimit, clientKey, type RateLimitRule } from "./ratelimit";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public details?: unknown,
  ) {
    super(message ?? code);
  }
}

export function json(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function errorResponse(status: number, code: string, message?: string, details?: unknown, headers?: HeadersInit) {
  return json({ error: { code, message: message ?? code, ...(details ? { details } : {}) } }, { status, headers });
}

export interface ApiContext {
  app: AppContext;
  req: Request;
  user: SessionUser | null;
  settings: RuntimeSettings;
  params: Record<string, string | string[]>;
}

export interface HandlerOptions {
  auth?: "optional" | "required" | "admin";
  rate?: RateLimitRule;
  /** Feature flag that must be on. */
  feature?: keyof RuntimeSettings["features"];
}

const MAX_BODY = 64 * 1024;

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.output<T>> {
  const len = Number(req.headers.get("Content-Length") ?? 0);
  if (len > MAX_BODY) throw new ApiError(413, "payload_too_large");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new ApiError(413, "payload_too_large");
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "invalid_json");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(422, "validation_failed", "Invalid input", parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  return parsed.data;
}

export function isAdmin(user: SessionUser | null, app: AppContext) {
  return !!user && (user.role === "admin" || app.config.adminEmails.includes(user.email.toLowerCase()));
}

/** Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax cookies). */
export function checkOrigin(req: Request, app: AppContext): boolean {
  const origin = req.headers.get("Origin");
  const self = new URL(req.url).origin;
  const allowed = new Set([self, new URL(app.config.appUrl).origin]);
  if (origin) return allowed.has(origin);
  return req.headers.get("Sec-Fetch-Site") === "same-origin";
}

export async function resolveUser(req: Request, app: AppContext): Promise<SessionUser | null> {
  if (!app.db) return null;
  const token = readCookie(req.headers.get("Cookie"), SESSION_COOKIE);
  if (!token) return null;
  try {
    return await getSessionUser(app.db, token, app.now());
  } catch {
    return null;
  }
}

export function apiHandler(opts: HandlerOptions, fn: (c: ApiContext) => Promise<Response>) {
  return async (req: Request, routeCtx?: { params?: Promise<Record<string, string | string[]>> }) => {
    const started = Date.now();
    let app: AppContext | null = null;
    try {
      app = await getAppContext();
      const user = await resolveUser(req, app);
      const settings = await loadSettings(app.db, app.kv);
      const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);

      if (mutating) {
        if (!checkOrigin(req, app)) throw new ApiError(403, "bad_origin");
        if (user) {
          const sent = req.headers.get("X-CSRF-Token") ?? "";
          if (!timingSafeEqual(sent, user.csrfToken)) throw new ApiError(403, "csrf_failed");
        }
      }
      if (opts.feature && !settings.features[opts.feature]) throw new ApiError(503, "feature_disabled");
      if (opts.auth === "required" && !user) throw new ApiError(401, "auth_required");
      if (opts.auth === "admin" && !isAdmin(user, app)) throw new ApiError(user ? 403 : 401, user ? "forbidden" : "auth_required");

      if (opts.rate) {
        const rl = await checkRateLimit(app.kv, opts.rate, await clientKey(req, user?.id ?? null, app.config.sessionSecret ?? "milesky"));
        if (!rl.allowed) {
          return errorResponse(429, "rate_limited", "Too many requests", undefined, { "Retry-After": String(rl.resetSeconds) });
        }
      }
      const params = (await routeCtx?.params) ?? {};
      const res = await fn({ app, req, user, settings, params });
      return res;
    } catch (err) {
      if (err instanceof ApiError) return errorResponse(err.status, err.code, err.message, err.details);
      log.error("api_unhandled", { path: new URL(req.url).pathname, method: req.method, err, ms: Date.now() - started });
      return errorResponse(500, "internal_error", "Something went wrong");
    }
  };
}

/** Single-segment route param as a string ("" when missing or a catch-all array). */
export function param(params: ApiContext["params"], key: string): string {
  const v = params[key];
  return typeof v === "string" ? v : "";
}
