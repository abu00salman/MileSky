/** Transactional email via the Resend HTTP API. Without RESEND_API_KEY emails are skipped (logged). */
import { log, maskEmail } from "@/lib/infra/log";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(
  msg: EmailMessage,
  cfg: { resendApiKey: string | null; from: string },
  fetchImpl: typeof fetch = fetch,
): Promise<"sent" | "skipped" | "failed"> {
  if (!cfg.resendApiKey) {
    log.info("email_skipped_no_provider", { to: maskEmail(msg.to), subject: msg.subject });
    return "skipped";
  }
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: cfg.from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    log.warn("email_failed", { status: res.status, to: maskEmail(msg.to) });
    return "failed";
  }
  return "sent";
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
