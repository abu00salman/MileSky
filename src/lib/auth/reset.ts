/**
 * Password reset: single-use tokens (only their SHA-256 hash is stored in D1), 30-minute expiry,
 * one live token per user. Requesting a reset never reveals whether an email is registered.
 */
import type { AppContext } from "@/lib/context";
import { first, nowIso, run, type DB } from "@/lib/db/util";
import { randomToken, sha256 } from "./crypto";
import { hashPassword } from "./password";
import { destroyAllSessions } from "./session";
import { escapeHtml, sendEmail } from "@/lib/notify/email";
import { log } from "@/lib/infra/log";

export const RESET_TTL_MINUTES = 30;

export async function requestPasswordReset(app: AppContext, db: DB, email: string, locale: "ar" | "en"): Promise<void> {
  const user = await first<{ id: string; locale: string; disabled: number }>(db, "SELECT id, locale, disabled FROM users WHERE email = ?", email);
  if (!user || user.disabled) return;
  const now = app.now();
  const token = randomToken(32);
  await run(db, "DELETE FROM password_resets WHERE user_id = ?", user.id);
  await run(
    db,
    "INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    await sha256(token),
    user.id,
    nowIso(now),
    new Date(now.getTime() + RESET_TTL_MINUTES * 60_000).toISOString(),
  );
  const ar = locale === "ar";
  const link = `${app.config.appUrl.replace(/\/$/, "")}/${locale}/reset-password#token=${token}`;
  const subject = ar ? "إعادة تعيين كلمة مرور مايل سكاي" : "Reset your MileSky password";
  const text = ar
    ? `طلبت إعادة تعيين كلمة المرور. افتح الرابط خلال ${RESET_TTL_MINUTES} دقيقة: ${link}\nإن لم تطلب ذلك فتجاهل هذه الرسالة.`
    : `You asked to reset your password. Open this link within ${RESET_TTL_MINUTES} minutes: ${link}\nIf you didn't ask for this, ignore this email.`;
  const html = `<div dir="${ar ? "rtl" : "ltr"}"><p>${escapeHtml(ar ? "طلبت إعادة تعيين كلمة المرور." : "You asked to reset your password.")}</p><p><a href="${escapeHtml(link)}">${escapeHtml(ar ? "تعيين كلمة مرور جديدة" : "Set a new password")}</a></p><p>${escapeHtml(ar ? `ينتهي الرابط خلال ${RESET_TTL_MINUTES} دقيقة. إن لم تطلب ذلك فتجاهل هذه الرسالة.` : `The link expires in ${RESET_TTL_MINUTES} minutes. If you didn't ask for this, ignore this email.`)}</p></div>`;
  const result = await sendEmail({ to: email, subject, text, html }, app.config.email, app.fetch);
  if (result !== "sent") log.warn("password_reset_email_not_sent", { result });
}

/** Returns the user id on success, or null when the token is unknown, used or expired. */
export async function completePasswordReset(app: AppContext, db: DB, token: string, password: string): Promise<string | null> {
  const hash = await sha256(token);
  const now = nowIso(app.now());
  const row = await first<{ user_id: string }>(db, "SELECT user_id FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?", hash, now);
  if (!row) return null;
  // Claim the token first (single use even under concurrent requests).
  const claimed = await run(db, "UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL", now, hash);
  if (!claimed) return null;
  await run(db, "UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(password), row.user_id);
  await destroyAllSessions(db, row.user_id);
  return row.user_id;
}

export async function purgePasswordResets(db: DB, now: Date) {
  const cutoff = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  await run(db, "DELETE FROM password_resets WHERE expires_at < ?", cutoff);
}
