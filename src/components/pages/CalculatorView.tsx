"use client";
import { useEffect, useId, useState } from "react";
import { useI18n } from "@/components/providers";
import { useMeta } from "@/components/useMeta";
import { buyMilesVsCash, cardReturn, cashVsMiles, familyTaxes, redemptionValue } from "@/lib/calculator/calc";
import { PEG_SOURCES } from "@/lib/calculator/currency";
import { fmt, formatDate, formatNumber } from "@/lib/i18n/format";

type Tab = "value" | "compare" | "taxes" | "buy" | "card";
const TABS: Tab[] = ["value", "compare", "taxes", "buy", "card"];

function Num({ label, value, onChange, step = "any" }: { label: string; value: string; onChange: (v: string) => void; step?: string }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="input" type="number" inputMode="decimal" min="0" step={step} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Result({ items, tone }: { items: [string, string][]; tone?: "ok" | "warn" | null }) {
  const { t } = useI18n();
  return (
    <section aria-live="polite" className={`rounded-2xl p-4 ${tone === "ok" ? "bg-[var(--color-ok-soft)]" : tone === "warn" ? "bg-[var(--color-warn-soft)]" : "surface-2"}`}>
      <h2 className="mb-2 text-sm font-semibold text-muted">{t.calculator.result}</h2>
      <dl className="grid gap-2 sm:grid-cols-2">
        {items.map(([k, v], i) => (
          <div key={`${i}-${k}`}>
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="text-lg font-bold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CalculatorView() {
  const { locale, t } = useI18n();
  const meta = useMeta();
  const [tab, setTab] = useState<Tab>("value");
  const [v, setV] = useState<Record<string, string>>({
    cash: "3200",
    taxes: "450",
    miles: "60000",
    pax: "2",
    valuation: "0.04",
    adults: "2",
    children: "2",
    childFactor: "0.75",
    extra: "0",
    balance: "40000",
    price1000: "95",
    spend: "8000",
    pps: "1",
    rFrom: "1",
    rTo: "1",
    fee: "0",
  });
  useEffect(() => {
    if (meta?.valuation.defaultSarPerMile) setV((p) => ({ ...p, valuation: String(meta.valuation.defaultSarPerMile) }));
  }, [meta]);
  const n = (k: string) => Math.max(0, Number(v[k]) || 0);
  const set = (k: string) => (val: string) => setV((p) => ({ ...p, [k]: val }));
  const sar = (x: number) => `${formatNumber(x, locale)} ${t.common.sar}`;
  const today = formatDate(new Date().toISOString(), locale);

  let body: React.ReactNode = null;
  if (tab === "value") {
    const r = redemptionValue({ cashPriceSar: n("cash"), taxesSar: n("taxes"), miles: n("miles") });
    body = (
      <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label={t.calculator.cashPrice} value={v.cash!} onChange={set("cash")} />
          <Num label={t.calculator.taxes} value={v.taxes!} onChange={set("taxes")} />
          <Num label={t.calculator.miles} value={v.miles!} onChange={set("miles")} step="1000" />
        </div>
        {r && (
          <Result
            items={[
              [t.calculator.valuePerMile, `${formatNumber(r.sarPerMile, locale)} ${t.common.sar}`],
              [t.calculator.valuePerMile, fmt(t.calculator.halalas, { n: formatNumber(r.halalasPerMile, locale) })],
              [t.calculator.saved, sar(r.savedSar)],
            ]}
          />
        )}
      </>
    );
  } else if (tab === "compare") {
    const r = cashVsMiles({ cashPricePerPaxSar: n("cash"), milesPerPax: n("miles"), taxesPerPaxSar: n("taxes"), passengers: n("pax") || 1, sarPerMile: n("valuation") });
    body = (
      <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label={t.calculator.cashPricePerPax} value={v.cash!} onChange={set("cash")} />
          <Num label={t.calculator.milesPerPax} value={v.miles!} onChange={set("miles")} step="1000" />
          <Num label={t.calculator.taxesPerPax} value={v.taxes!} onChange={set("taxes")} />
          <Num label={t.calculator.passengers} value={v.pax!} onChange={set("pax")} step="1" />
          <Num label={t.calculator.valuation} value={v.valuation!} onChange={set("valuation")} step="0.005" />
        </div>
        <Result
          tone={r.recommendation === "miles" ? "ok" : r.recommendation === "cash" ? "warn" : null}
          items={[
            [t.calculator.cashTotal, sar(r.cashTotal)],
            [t.calculator.awardTotal, sar(r.awardTotalSar)],
            [t.calculator.result, r.recommendation === "miles" ? t.calculator.recommendMiles : r.recommendation === "cash" ? t.calculator.recommendCash : t.calculator.recommendEqual],
            [t.calculator.valuePerMile, r.effectiveSarPerMile == null ? t.common.unknown : `${formatNumber(r.effectiveSarPerMile, locale)} ${t.common.sar}`],
          ]}
        />
      </>
    );
  } else if (tab === "taxes") {
    const r = familyTaxes({ taxesPerPaxSar: n("taxes"), adults: n("adults"), children: n("children"), childTaxFactor: Math.min(1, n("childFactor")), extraFeesSar: n("extra") });
    body = (
      <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label={t.calculator.taxesPerPax} value={v.taxes!} onChange={set("taxes")} />
          <Num label={t.calculator.adults} value={v.adults!} onChange={set("adults")} step="1" />
          <Num label={t.calculator.children} value={v.children!} onChange={set("children")} step="1" />
          <Num label={t.calculator.childFactor} value={v.childFactor!} onChange={set("childFactor")} step="0.05" />
          <Num label={t.calculator.extraFees} value={v.extra!} onChange={set("extra")} />
        </div>
        <Result items={[[t.calculator.totalTaxes, sar(r.total)], [t.calculator.perPerson, sar(r.perPerson)]]} />
      </>
    );
  } else if (tab === "buy") {
    const r = buyMilesVsCash({ milesNeeded: n("miles"), balance: n("balance"), pricePer1000Sar: n("price1000"), taxesSar: n("taxes"), cashPriceSar: n("cash") });
    body = (
      <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label={t.calculator.miles} value={v.miles!} onChange={set("miles")} step="1000" />
          <Num label={t.calculator.balance} value={v.balance!} onChange={set("balance")} step="1000" />
          <Num label={t.calculator.pricePer1000} value={v.price1000!} onChange={set("price1000")} />
          <Num label={t.calculator.taxes} value={v.taxes!} onChange={set("taxes")} />
          <Num label={t.calculator.cashPrice} value={v.cash!} onChange={set("cash")} />
        </div>
        <Result
          tone={r.cheaperThanCash ? "ok" : "warn"}
          items={[
            [t.calculator.toBuy, `${formatNumber(r.toBuy, locale)} ${t.common.miles}`],
            [t.calculator.buyCost, sar(r.buyCost)],
            [t.calculator.result, r.cheaperThanCash ? t.calculator.cheaper : t.calculator.pricier],
          ]}
        />
      </>
    );
  } else {
    const r = cardReturn({ monthlySpendSar: n("spend"), pointsPerSar: n("pps"), transferFrom: n("rFrom"), transferTo: n("rTo"), sarPerMile: n("valuation"), annualFeeSar: n("fee") });
    body = (
      <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Num label={t.calculator.monthlySpend} value={v.spend!} onChange={set("spend")} />
          <Num label={t.calculator.pointsPerSar} value={v.pps!} onChange={set("pps")} step="0.1" />
          <Num label={`${t.calculator.transferRatio} — ${t.common.from}`} value={v.rFrom!} onChange={set("rFrom")} step="0.5" />
          <Num label={`${t.calculator.transferRatio} — ${t.common.to}`} value={v.rTo!} onChange={set("rTo")} step="0.5" />
          <Num label={t.calculator.annualFee} value={v.fee!} onChange={set("fee")} />
          <Num label={t.calculator.valuation} value={v.valuation!} onChange={set("valuation")} step="0.005" />
        </div>
        <Result
          items={[
            [t.calculator.yearlyMiles, formatNumber(r.miles, locale)],
            [t.calculator.netValue, sar(r.netSar)],
            [t.calculator.returnPct, `${formatNumber(r.returnPct, locale)}%`],
          ]}
        />
      </>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.calculator.title}</h1>
        <p className="text-muted">{t.calculator.subtitle}</p>
      </header>
      <div role="tablist" aria-label={t.calculator.title} className="flex gap-2 overflow-x-auto pb-1">
        {TABS.map((k) => (
          <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} aria-controls="calc-panel" className="chip shrink-0" data-active={tab === k} onClick={() => setTab(k)}>
            {t.calculator.tabs[k]}
          </button>
        ))}
      </div>
      <section id="calc-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="card space-y-5 p-5">
        {body}
      </section>
      <section className="card p-5 text-sm" aria-labelledby="assume">
        <h2 id="assume" className="mb-2 font-semibold">
          {t.calculator.assumptions}
        </h2>
        <ul className="list-disc space-y-1 ps-5 text-muted">
          <li>{t.calculator.assumptionValuation}</li>
          <li>
            {t.calculator.assumptionFx} <span className="text-xs">({PEG_SOURCES})</span>
          </li>
          <li>{fmt(t.calculator.assumptionInputs, { date: today })}</li>
          {meta?.valuation.note && <li>{meta.valuation.note}</li>}
        </ul>
      </section>
    </div>
  );
}
