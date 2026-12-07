import type { AppConfig } from "@/lib/config";
import type { RuntimeSettings } from "@/lib/settings";
import type { AwardProvider } from "./types";
import { SeatsAeroProvider } from "./seatsaero/provider";
import type { SeatsAeroAuth } from "./seatsaero/client";
import { DemoProvider } from "./demo/provider";

export interface RegisteredProvider {
  provider: AwardProvider;
  enabled: boolean;
  settings: RuntimeSettings["providers"][string];
}

/**
 * Builds the provider list for a request. New sources are added here and nowhere else:
 * implement AwardProvider, register it, and add default settings in settings.ts.
 *
 * @param userAuth OAuth token of the signed-in user (when they connected their Seats.aero account);
 *                 takes precedence over the server API key so their own quota is used.
 */
export function buildProviders(config: AppConfig, settings: RuntimeSettings, userAuth?: SeatsAeroAuth | null): RegisteredProvider[] {
  const list: RegisteredProvider[] = [];
  const seatsAuth: SeatsAeroAuth | null = userAuth ?? (config.seatsAero.apiKey ? { kind: "api_key", key: config.seatsAero.apiKey } : null);
  const sa = settings.providers["seats.aero"]!;
  list.push({ provider: new SeatsAeroProvider({ baseUrl: config.seatsAero.baseUrl, auth: seatsAuth, maxPages: 2 }), enabled: sa.enabled, settings: sa });

  // Demo data: development/test only, never production, always labelled.
  if (config.demoEnabled) {
    const d = settings.providers.demo!;
    list.push({ provider: new DemoProvider(), enabled: d.enabled, settings: d });
  }
  return list;
}
