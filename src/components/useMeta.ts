"use client";
import { useEffect, useState } from "react";

export interface MetaProgram {
  id: string;
  name: { ar: string; en: string };
  currency: { ar: string; en: string };
  color: string;
  officialUrl: string;
  airline: string;
}
export interface Meta {
  airlines: Record<string, { ar: string; en: string }>;
  programs: MetaProgram[];
  valuation: { defaultSarPerMile: number; perProgram: Record<string, number>; note: string; updatedAt: string };
  demo: boolean;
  countries: { code: string; ar: string; en: string }[];
}

let promise: Promise<Meta | null> | null = null;
let cached: Meta | null = null;

export function loadMeta(): Promise<Meta | null> {
  promise ??= fetch("/api/v1/meta")
    .then((r) => (r.ok ? (r.json() as Promise<Meta>) : null))
    .then((m) => (cached = m))
    .catch(() => {
      promise = null;
      return null;
    });
  return promise;
}

export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(cached);
  useEffect(() => {
    if (!cached) void loadMeta().then(setMeta);
  }, []);
  return meta;
}
