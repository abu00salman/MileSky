/** Dependency-free domain constants (safe to import from client components). */
export const CABINS = ["economy", "premium", "business", "first"] as const;
export type Cabin = (typeof CABINS)[number];

export const REGIONS = ["Middle East", "Europe", "Asia", "Africa", "North America", "South America", "Oceania"] as const;
export type Region = (typeof REGIONS)[number];

export const SORTS = ["miles", "duration", "value", "date"] as const;
export type SortKey = (typeof SORTS)[number];

export const WINDOW_DAYS = [7, 30, 60, 90, 180, 365] as const;

export const EXPLORE_PRESETS = ["balance", "business", "cheapest", "fromSaudi", "family", "weekend", "direct", "confirmed"] as const;
export type ExplorePreset = (typeof EXPLORE_PRESETS)[number];
