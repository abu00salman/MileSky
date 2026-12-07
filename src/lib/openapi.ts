/** OpenAPI 3.1 description of the public MileSky REST API (served at /api/v1/openapi.json). */
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const err = { description: "Error", content: { "application/json": { schema: ref("Error") } } };
const ok = (schema: object, description = "OK") => ({ description, content: { "application/json": { schema } } });
const q = (name: string, schema: object, description: string, required = false) => ({ name, in: "query", required, schema, description });

const searchParams = [
  q("from", { type: "string", example: "JED,RUH" }, "Comma-separated origin IATA codes (max 10).", true),
  q("to", { type: "string", example: "LHR | country:GB | region:Europe | anywhere" }, "Destination: airport codes, country:<ISO2>, region:<name> or anywhere.", true),
  q("trip", { type: "string", enum: ["oneway", "roundtrip"], default: "oneway" }, "Trip type."),
  q("start", { type: "string", format: "date" }, "Outbound window start (inclusive).", true),
  q("end", { type: "string", format: "date" }, "Outbound window end (inclusive, ≤365 days).", true),
  q("rstart", { type: "string", format: "date" }, "Return window start (round trip)."),
  q("rend", { type: "string", format: "date" }, "Return window end (round trip)."),
  q("cabins", { type: "string", default: "economy,business" }, "economy, premium, business, first (comma-separated)."),
  q("pax", { type: "integer", minimum: 1, maximum: 9, default: 1 }, "Passengers."),
  q("direct", { type: "string", enum: ["1", "0"] }, "Direct flights only (offers with unknown directness are kept)."),
  q("maxMiles", { type: "integer" }, "Max miles per passenger."),
  q("maxTaxes", { type: "integer" }, "Max taxes per passenger in SAR (only applied when the currency is convertible)."),
  q("programs", { type: "string", example: "alfursan,skywards" }, "Program ids; empty = all."),
  q("sort", { type: "string", enum: ["miles", "duration", "value", "date"], default: "miles" }, "Sort order."),
];

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "MileSky API",
    version: "1.0.0",
    description:
      "Award-seat search for Saudi and global travellers. Values that a source does not provide are returned as null (Unknown) — never as 0. Demo data is only available in development and is flagged with source.isDemo=true.\n\nAuthentication: session cookie (ms_session). State-changing requests from a signed-in session must send the X-CSRF-Token header returned by /auth/me.",
  },
  servers: [{ url: "/api/v1" }],
  tags: ["Search", "Account", "Radar", "Wallet", "AI", "System", "Admin"].map((name) => ({ name })),
  paths: {
    "/search": { get: { tags: ["Search"], summary: "Search award availability", parameters: searchParams, responses: { 200: ok(ref("SearchResponse")), 422: err, 429: err } } },
    "/calendar": { get: { tags: ["Search"], summary: "Per-day calendar (min miles, seats, status)", parameters: searchParams, responses: { 200: ok({ type: "object" }), 422: err } } },
    "/offers/{id}": {
      get: { tags: ["Search"], summary: "Offer itinerary details", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: ok({ type: "object" }), 404: err } },
    },
    "/explore": { get: { tags: ["Search"], summary: "Run an Explore preset", parameters: [q("preset", { type: "string" }, "Preset id", true), q("from", { type: "string" }, "Origins", true), q("balance", { type: "integer" }, "Miles balance (balance preset)")], responses: { 200: ok({ type: "object" }) } } },
    "/airports": { get: { tags: ["Search"], summary: "Airport autocomplete", parameters: [q("q", { type: "string" }, "Code, city or country (Arabic/English)"), q("limit", { type: "integer", maximum: 20 }, "Max results")], responses: { 200: ok({ type: "object" }) } } },
    "/meta": { get: { tags: ["System"], summary: "Programs, regions, cabins and public feature flags", responses: { 200: ok({ type: "object" }) } } },
    "/status": { get: { tags: ["System"], summary: "Source health, quotas and circuit breakers", responses: { 200: ok({ type: "object" }) } } },
    "/auth/register": { post: { tags: ["Account"], summary: "Create account", requestBody: { content: { "application/json": { schema: ref("Credentials") } } }, responses: { 201: ok({ type: "object" }), 409: err, 422: err } } },
    "/auth/login": { post: { tags: ["Account"], summary: "Sign in", requestBody: { content: { "application/json": { schema: ref("Credentials") } } }, responses: { 200: ok({ type: "object" }), 401: err } } },
    "/auth/logout": { post: { tags: ["Account"], summary: "Sign out", responses: { 200: ok({ type: "object" }) } } },
    "/auth/me": { get: { tags: ["Account"], summary: "Current user + CSRF token + public flags", responses: { 200: ok({ type: "object" }) } } },
    "/profile": {
      get: { tags: ["Account"], summary: "Profile", responses: { 200: ok({ type: "object" }), 401: err } },
      patch: { tags: ["Account"], summary: "Update profile / change password", responses: { 200: ok({ type: "object" }) } },
      delete: { tags: ["Account"], summary: "Delete account and all personal data", responses: { 200: ok({ type: "object" }) } },
    },
    "/profile/export": { get: { tags: ["Account"], summary: "Export personal data (PDPL)", responses: { 200: ok({ type: "object" }) } } },
    "/saved-searches": { get: { tags: ["Account"], summary: "List saved searches", responses: { 200: ok({ type: "object" }) } }, post: { tags: ["Account"], summary: "Save a search", responses: { 201: ok({ type: "object" }) } } },
    "/radar": { get: { tags: ["Radar"], summary: "List alerts (watches)", responses: { 200: ok({ type: "object" }) } }, post: { tags: ["Radar"], summary: "Create a watch", responses: { 201: ok({ type: "object" }) } } },
    "/radar/{id}": { patch: { tags: ["Radar"], summary: "Pause/resume/update", responses: { 200: ok({ type: "object" }) } }, delete: { tags: ["Radar"], summary: "Delete watch", responses: { 200: ok({ type: "object" }) } } },
    "/radar/alerts": { get: { tags: ["Radar"], summary: "Recent alert matches", responses: { 200: ok({ type: "object" }) } } },
    "/push/vapid-key": { get: { tags: ["Radar"], summary: "Web Push public key", responses: { 200: ok({ type: "object" }) } } },
    "/push/subscribe": { post: { tags: ["Radar"], summary: "Register push subscription", responses: { 201: ok({ type: "object" }) } }, delete: { tags: ["Radar"], summary: "Remove subscription", responses: { 200: ok({ type: "object" }) } } },
    "/wallet": { get: { tags: ["Wallet"], summary: "Balances + expiry reminders", responses: { 200: ok({ type: "object" }) } }, put: { tags: ["Wallet"], summary: "Upsert a balance (manual; never airline passwords)", responses: { 200: ok({ type: "object" }) } } },
    "/wallet/{programId}": { delete: { tags: ["Wallet"], summary: "Remove a balance", responses: { 200: ok({ type: "object" }) } } },
    "/wallet/transfer-partners": { get: { tags: ["Wallet"], summary: "Verified bank → airline transfer rules", responses: { 200: ok({ type: "object" }) } } },
    "/ai/chat": {
      post: {
        tags: ["AI"],
        summary: "Grounded assistant (answers only from search-engine results)",
        requestBody: { content: { "application/json": { schema: { type: "object", properties: { messages: { type: "array", items: { type: "object", properties: { role: { enum: ["user", "assistant"] }, content: { type: "string" } } } }, locale: { enum: ["ar", "en"] } }, required: ["messages"] } } } },
        responses: { 200: ok({ type: "object" }), 429: err, 503: err },
      },
    },
    "/admin/{path}": { get: { tags: ["Admin"], summary: "Admin dashboard API (role admin)", parameters: [{ name: "path", in: "path", required: true, schema: { type: "string" } }], responses: { 200: ok({ type: "object" }), 403: err } } },
  },
  components: {
    schemas: {
      Error: { type: "object", properties: { error: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, details: {} } } } },
      Credentials: { type: "object", required: ["email", "password"], properties: { email: { type: "string", format: "email" }, password: { type: "string", minLength: 10 }, name: { type: "string" } } },
      Money: { type: "object", properties: { amount: { type: "number" }, currency: { type: "string" } } },
      AwardOffer: {
        type: "object",
        description: "Unified Flight Schema. Nullable fields are Unknown when null.",
        properties: {
          id: { type: "string" },
          program: { type: "string" },
          airlines: { type: ["array", "null"], items: { type: "string" } },
          origin: { type: "string" },
          destination: { type: "string" },
          date: { type: "string", format: "date" },
          cabin: { enum: ["economy", "premium", "business", "first"] },
          milesCost: { type: ["integer", "null"] },
          taxes: { oneOf: [ref("Money"), { type: "null" }] },
          seatsRemaining: { type: ["integer", "null"] },
          direct: { type: ["boolean", "null"] },
          stops: { type: ["integer", "null"] },
          durationMinutes: { type: ["integer", "null"] },
          departsAt: { type: ["string", "null"] },
          arrivesAt: { type: ["string", "null"] },
          flightNumbers: { type: ["array", "null"], items: { type: "string" } },
          bookingUrl: { type: ["string", "null"] },
          source: { type: "object", properties: { provider: { type: "string" }, label: { type: "string" }, isDemo: { type: "boolean" } } },
          lastUpdated: { type: ["string", "null"], format: "date-time" },
        },
      },
      SearchResponse: {
        type: "object",
        properties: {
          query: { type: "object" },
          outbound: { type: "array", items: ref("AwardOffer") },
          inbound: { type: "array", items: ref("AwardOffer") },
          providers: { type: "array", items: { type: "object", properties: { provider: { type: "string" }, state: { enum: ["ok", "not_configured", "disabled", "quota_exhausted", "circuit_open", "error", "unsupported_query"] }, resultCount: { type: "integer" }, cached: { type: "boolean" }, isDemo: { type: "boolean" } } } },
          hasLiveData: { type: "boolean" },
          generatedAt: { type: "string", format: "date-time" },
        },
      },
    },
  },
} as const;
