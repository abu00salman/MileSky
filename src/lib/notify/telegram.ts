/**
 * Telegram channel — prepared, not enabled. To enable: add TELEGRAM_BOT_TOKEN, a /start deep-link flow
 * that stores the user's chat id (new table telegram_links), and add "telegram" to Radar channels.
 */
export interface Notifier {
  channel: "email" | "push" | "telegram";
  send(userId: string, message: { title: string; body: string; url: string }): Promise<"sent" | "skipped" | "failed">;
}

export function telegramAvailable(token: string | null) {
  return false && !!token;
}
