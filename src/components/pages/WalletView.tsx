"use client";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useI18n, useSession } from "@/components/providers";
import { api } from "@/lib/client/api";
import { PROGRAMS, getProgram } from "@/lib/domain/programs";
import { BANK_PROGRAMS, expiryReminders, milesGap, transferSuggestions, type TransferRule, type WalletBalance } from "@/lib/wallet/core";
import { EmptyState, InfoNote } from "@/components/results/Results";
import { fmt, formatNumber, formatDate } from "@/lib/i18n/format";

const LOCAL_KEY = "ms-wallet";

function programLabel(id: string, locale: "ar" | "en") {
  return getProgram(id)?.name[locale] ?? BANK_PROGRAMS.find((b) => b.id === id)?.name[locale] ?? id;
}

export function WalletView() {
  const { locale, t } = useI18n();
  const { user, loading } = useSession();
  const id = useId();
  const [items, setItems] = useState<WalletBalance[]>([]);
  const [rules, setRules] = useState<TransferRule[]>([]);
  const [form, setForm] = useState({ programId: PROGRAMS[0]!.id, balance: "", expiresOn: "" });
  const [gap, setGap] = useState({ programId: PROGRAMS[0]!.id, miles: "", pax: 1 });
  const [status, setStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (user) {
      const r = await api<{ items: WalletBalance[] }>("/api/v1/wallet").catch(() => ({ items: [] }));
      setItems(r.items);
    } else {
      try {
        setItems(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]") as WalletBalance[]);
      } catch {
        setItems([]);
      }
    }
  }, [user]);

  useEffect(() => {
    if (!loading) void load();
  }, [loading, load]);
  useEffect(() => {
    api<{ items: TransferRule[] }>("/api/v1/wallet/transfer-partners")
      .then((r) => setRules(r.items))
      .catch(() => setRules([]));
  }, []);

  const persistLocal = (next: WalletBalance[]) => {
    setItems(next);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const balance = Number(form.balance);
    if (!Number.isFinite(balance) || balance < 0) return;
    const entry: WalletBalance = { programId: form.programId, balance, expiresOn: form.expiresOn || null };
    setStatus(null);
    try {
      if (user) {
        await api("/api/v1/wallet", { method: "PUT", json: entry });
        await load();
      } else {
        persistLocal([...items.filter((i) => i.programId !== entry.programId), entry]);
      }
      setForm((f) => ({ ...f, balance: "", expiresOn: "" }));
      setStatus(t.common.saved);
    } catch {
      setStatus(t.common.error);
    }
  };
  const remove = async (programId: string) => {
    if (user) {
      await api(`/api/v1/wallet/${encodeURIComponent(programId)}`, { method: "DELETE" });
      await load();
    } else persistLocal(items.filter((i) => i.programId !== programId));
  };

  const airline = items.filter((i) => getProgram(i.programId));
  const banks = items.filter((i) => !getProgram(i.programId));
  const total = airline.reduce((s, i) => s + i.balance, 0);
  const reminders = useMemo(() => expiryReminders(items, new Date()), [items]);
  const balances = Object.fromEntries(items.map((i) => [i.programId, i.balance]));
  const g = milesGap(balances[gap.programId] ?? 0, Number(gap.miles) || 0, gap.pax);
  const suggestions = gap.miles ? transferSuggestions(g.missing, gap.programId, rules, balances) : [];

  const Row = ({ i }: { i: WalletBalance }) => (
    <li className="flex flex-wrap items-center justify-between gap-2 border-b border-theme py-3 last:border-0">
      <span>
        <span className="block font-medium">{programLabel(i.programId, locale)}</span>
        {i.expiresOn && (
          <span className="text-xs text-muted">
            {t.wallet.expires}: {formatDate(i.expiresOn, locale)}
          </span>
        )}
      </span>
      <span className="flex items-center gap-3">
        <span className="text-lg font-bold">{formatNumber(i.balance, locale)}</span>
        <button className="btn btn-ghost !min-h-9 !px-3 text-sm text-[var(--color-danger)]" onClick={() => remove(i.programId)} aria-label={`${t.common.delete} ${programLabel(i.programId, locale)}`}>
          {t.common.delete}
        </button>
      </span>
    </li>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.wallet.title}</h1>
        <p className="text-muted">{t.wallet.subtitle}</p>
      </header>
      {/* Fixed-height slot: the note depends on the session, which loads after paint (avoids layout shift). */}
      <div className="min-h-14">{!loading && <InfoNote>{user ? t.wallet.synced : t.wallet.localOnly}</InfoNote>}</div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="bal">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="bal" className="font-semibold">
              {t.wallet.airlinePrograms}
            </h2>
            <span className="text-sm text-muted">
              {t.wallet.total}: <strong className="text-[var(--text)]">{formatNumber(total, locale)}</strong>
            </span>
          </div>
          {airline.length === 0 ? <p className="py-4 text-muted">{t.wallet.empty}</p> : <ul>{airline.map((i) => <Row key={i.programId} i={i} />)}</ul>}
          {banks.length > 0 && (
            <>
              <h3 className="mb-1 mt-4 font-semibold">{t.wallet.bankPrograms}</h3>
              <ul>{banks.map((i) => <Row key={i.programId} i={i} />)}</ul>
            </>
          )}
        </section>

        <form onSubmit={save} className="card space-y-4 p-5" aria-labelledby="add">
          <h2 id="add" className="font-semibold">
            {t.wallet.addBalance}
          </h2>
          <div>
            <label className="label" htmlFor={`${id}-p`}>
              {t.wallet.program}
            </label>
            <select id={`${id}-p`} className="input" value={form.programId} onChange={(e) => setForm({ ...form, programId: e.target.value })}>
              <optgroup label={t.wallet.airlinePrograms}>
                {PROGRAMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name[locale]}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t.wallet.bankPrograms}>
                {BANK_PROGRAMS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name[locale]}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`${id}-b`}>
                {t.wallet.balance}
              </label>
              <input id={`${id}-b`} required className="input" inputMode="numeric" value={form.balance} onChange={(e) => setForm({ ...form, balance: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-e`}>
                {t.wallet.expires} ({t.common.optional})
              </label>
              <input id={`${id}-e`} type="date" className="input" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn btn-primary" type="submit">
              {t.common.save}
            </button>
            {status && <span role="status">{status}</span>}
          </div>
        </form>
      </div>

      {reminders.length > 0 && (
        <section className="card p-5" aria-labelledby="rem">
          <h2 id="rem" className="mb-3 font-semibold">
            {t.wallet.reminders}
          </h2>
          <ul className="space-y-2">
            {reminders.map((r) => (
              <li key={r.programId} className="flex items-center justify-between gap-2">
                <span>{programLabel(r.programId, locale)}</span>
                <span className={`badge ${r.level === "expired" || r.level === "urgent" ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]" : "bg-[var(--color-warn-soft)] text-[var(--color-warn)]"}`}>
                  {r.daysLeft < 0 ? t.wallet.expired : fmt(t.wallet.daysLeft, { n: r.daysLeft })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-4 p-5" aria-labelledby="gap">
        <h2 id="gap" className="font-semibold">
          {t.wallet.gapTitle}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor={`${id}-gp`}>
              {t.wallet.program}
            </label>
            <select id={`${id}-gp`} className="input" value={gap.programId} onChange={(e) => setGap({ ...gap, programId: e.target.value })}>
              {PROGRAMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name[locale]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-gm`}>
              {t.wallet.milesNeeded}
            </label>
            <input id={`${id}-gm`} className="input" inputMode="numeric" value={gap.miles} onChange={(e) => setGap({ ...gap, miles: e.target.value.replace(/\D/g, "") })} />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-gx`}>
              {t.wallet.passengers}
            </label>
            <select id={`${id}-gx`} className="input" value={gap.pax} onChange={(e) => setGap({ ...gap, pax: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        {gap.miles && (
          <p role="status" className={`rounded-2xl px-4 py-3 font-semibold ${g.enough ? "bg-[var(--color-ok-soft)] text-[var(--color-ok)]" : "bg-[var(--color-warn-soft)] text-[var(--color-warn)]"}`}>
            {g.enough ? t.wallet.enough : fmt(t.wallet.missing, { n: formatNumber(g.missing, locale) })}
          </p>
        )}
        <div>
          <h3 className="mb-2 font-semibold">{t.wallet.transfers}</h3>
          {rules.length === 0 ? (
            <p className="text-sm text-muted">{t.wallet.noTransfers}</p>
          ) : suggestions.length === 0 ? (
            <p className="text-sm text-muted">—</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {suggestions.map((s) => (
                <li key={s.bankProgram} className="surface-2 rounded-2xl p-3">
                  <strong>{programLabel(s.bankProgram, locale)}</strong> → {programLabel(s.airlineProgram, locale)} ({s.ratioFrom}:{s.ratioTo}) · {fmt(t.wallet.pointsNeeded, { n: formatNumber(s.pointsNeeded, locale) })}
                  <span className="block text-xs text-muted">
                    {t.wallet.verifiedOn} {formatDate(s.verifiedAt, locale)} ·{" "}
                    <a className="link" href={s.sourceUrl} target="_blank" rel="noopener noreferrer">
                      {t.wallet.officialTerms}
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {items.length === 0 && !loading && <EmptyState title={t.wallet.empty} />}
    </div>
  );
}
