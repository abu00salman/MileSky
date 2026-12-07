import { apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { chat, chatInputSchema } from "@/lib/ai/assistant";

export const POST = apiHandler({ auth: "optional", rate: RULES.ai, feature: "ai" }, async ({ app, req, user, settings }) => {
  const body = await readJson(req, chatInputSchema);
  const reply = await chat(app, settings, user, body.messages, body.locale);
  return json(reply);
});
