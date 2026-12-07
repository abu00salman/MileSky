/**
 * Structured JSON logging. Workers Logs / Observability index the JSON fields.
 * Never log secrets, tokens, passwords or full email addresses.
 */
type Level = "debug" | "info" | "warn" | "error";

const REDACT_KEYS = /pass|secret|token|authorization|api[-_]?key|cookie|session/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || typeof value !== "object") {
    if (typeof value === "string" && /@/.test(value) && /^[^\s@]+@[^\s@]+$/.test(value)) {
      return maskEmail(value);
    }
    return value;
  }
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = REDACT_KEYS.test(k) ? "[redacted]" : redact(v, depth + 1);
  return out;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!user || !domain) return "[email]";
  return `${user.slice(0, 1)}***@${domain}`;
}

function emit(level: Level, event: string, fields?: Record<string, unknown>) {
  const line = JSON.stringify({ level, event, ts: new Date().toISOString(), ...(redact(fields ?? {}) as object) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else if (process.env.NODE_ENV !== "test") console.log(line);
}

export const log = {
  debug: (event: string, f?: Record<string, unknown>) => {
    if (process.env.MILESKY_DEBUG) emit("debug", event, f);
  },
  info: (event: string, f?: Record<string, unknown>) => emit("info", event, f),
  warn: (event: string, f?: Record<string, unknown>) => emit("warn", event, f),
  error: (event: string, f?: Record<string, unknown>) => emit("error", event, f),
};
