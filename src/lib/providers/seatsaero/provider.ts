import type { AwardOffer, Region } from "@/lib/domain/schema";
import { getProgram } from "@/lib/domain/programs";
import { getAirport } from "@/lib/geo/airports";
import { getJSON, putJSON } from "@/lib/infra/kv";
import type { AwardProvider, OfferDetails, ProviderDeps, ProviderHealth, ProviderSearchParams } from "../types";
import { ProviderNotConfiguredError } from "../types";
import { SeatsAeroClient, type SeatsAeroAuth, type SeatsAvailability } from "./client";
import { PROVIDER_ID, PROVIDER_LABEL, mapAvailability, mapTrips, parseOfferId } from "./mapper";

export interface SeatsAeroConfig {
  baseUrl: string;
  auth: SeatsAeroAuth | null;
  /** Max pages to follow per cached search (each page = 1 API call). */
  maxPages?: number;
}

const SUPPORTED = ["alfursan", "privilege-club", "skywards", "etihad-guest"];

export class SeatsAeroProvider implements AwardProvider {
  readonly id = PROVIDER_ID;
  readonly label = PROVIDER_LABEL;
  readonly isDemo = false;
  readonly maxWindowDays = 365;

  constructor(private cfg: SeatsAeroConfig) {}

  supportedPrograms() {
    return SUPPORTED;
  }

  health(): ProviderHealth {
    if (!this.cfg.auth) return { configured: false, reason: "missing SEATS_AERO_API_KEY or OAuth connection", authMode: "none" };
    return { configured: true, authMode: this.cfg.auth.kind };
  }

  private client(deps: ProviderDeps) {
    if (!this.cfg.auth) throw new ProviderNotConfiguredError("Seats.aero is not configured");
    return new SeatsAeroClient(this.cfg.baseUrl, this.cfg.auth, deps.fetch);
  }

  private sources(programs: string[]) {
    return programs
      .filter((p) => SUPPORTED.includes(p))
      .map((p) => getProgram(p)!.seatsAeroSource);
  }

  private originRegions(origins: string[]): Region[] {
    const set = new Set<Region>();
    for (const o of origins) {
      const a = getAirport(o);
      if (a) set.add(a.region);
    }
    return [...set];
  }

  estimateCalls(p: ProviderSearchParams): number {
    if (p.destinations) return 1;
    return this.sources(p.programs).length * Math.max(1, this.originRegions(p.origins).length);
  }

  async search(p: ProviderSearchParams, deps: ProviderDeps): Promise<AwardOffer[]> {
    const sources = this.sources(p.programs);
    if (!sources.length) return [];
    const client = this.client(deps);
    const rows: SeatsAvailability[] = [];

    if (p.destinations) {
      const maxPages = this.cfg.maxPages ?? 1;
      let skip = 0;
      let cursor: number | string | undefined;
      for (let page = 0; page < maxPages; page++) {
        const res = await client.cachedSearch({
          origins: p.origins,
          destinations: p.destinations,
          startDate: p.startDate,
          endDate: p.endDate,
          cabins: p.cabins,
          sources,
          directOnly: p.directOnly,
          take: 500,
          skip: skip || undefined,
          cursor,
        });
        const data = res.data ?? [];
        rows.push(...(data as SeatsAvailability[]));
        if (!res.hasMore || data.length === 0) break;
        cursor = res.cursor ?? undefined;
        skip += data.length;
      }
    } else {
      const origins = new Set(p.origins);
      for (const source of sources) {
        for (const region of this.originRegions(p.origins)) {
          const res = await client.bulkAvailability({
            source,
            startDate: p.startDate,
            endDate: p.endDate,
            originRegion: region,
            destinationRegion: p.destinationRegion ?? undefined,
            take: 1000,
          });
          for (const r of (res.data ?? []) as SeatsAvailability[]) {
            if (origins.has(r.Route.OriginAirport.toUpperCase())) rows.push(r);
          }
        }
      }
    }

    const seen = new Set<string>();
    const offers: AwardOffer[] = [];
    for (const r of rows) {
      for (const o of mapAvailability(r, p.cabins, p.directOnly)) {
        if (seen.has(o.id)) continue;
        seen.add(o.id);
        if (o.date < p.startDate || o.date > p.endDate) continue;
        offers.push(o);
      }
    }
    return offers;
  }

  async details(offerId: string, deps: ProviderDeps): Promise<OfferDetails | null> {
    const parsed = parseOfferId(offerId);
    if (!parsed) return null;
    const key = `trips:${parsed.availabilityId}:${parsed.cabin}`;
    const cached = await getJSON<OfferDetails>(deps.kv, key);
    if (cached) return cached;
    const res = await this.client(deps).trips(parsed.availabilityId);
    const details = mapTrips(offerId, parsed.cabin, res.data ?? [], res.booking_links ?? []);
    await putJSON(deps.kv, key, details, 30 * 60);
    return details;
  }
}
