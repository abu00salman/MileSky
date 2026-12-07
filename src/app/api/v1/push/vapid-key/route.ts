import { apiHandler, json } from "@/lib/security/api";

export const GET = apiHandler({}, async ({ app, settings }) => json({ publicKey: settings.features.webPush ? (app.config.push?.publicKey ?? null) : null }));
