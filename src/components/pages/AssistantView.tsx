"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import type { AwardOffer, ProviderOutcome } from "@/lib/domain/schema";
import { OfferCard, ProviderStatus } from "@/components/results/Results";
import { IconSpark } from "@/components/ui/icons";

interface GroundedSearch {
  link: string;
  offers: AwardOffer[];
  total: number;
  providers: ProviderOutcome[];
  hasLiveData: boolean;
  isDemo: boolean;
}
interface Reply {
  mode: "llm" | "rules";
  answer: string;
  searches: GroundedSearch[];
}
interface Turn {
  role: "user" | "assistant";
  content: string;
  reply?: Reply;
}

export function AssistantView() {
  const { locale, t } = useI18n();
  const id = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Block body: in current browsers scrollIntoView() returns a Promise, which React would treat as a cleanup.
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy]);

  const send = async (content: string) => {
    const q = content.trim();
    if (!q || busy) return;
    const next: Turn[] = [...turns, { role: "user", content: q }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const reply = await api<Reply>("/api/v1/ai/chat", {
        method: "POST",
        json: { locale, messages: next.slice(-12).map((x) => ({ role: x.role, content: x.content.slice(0, 2000) })) },
      });
      setTurns([...next, { role: "assistant", content: reply.answer, reply }]);
    } catch (e) {
      const msg = e instanceof ClientApiError && e.status === 503 ? (locale === "ar" ? "المساعد غير مفعل حاليًا." : "The assistant is currently disabled.") : t.common.error;
      setTurns([...next, { role: "assistant", content: msg }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
          <IconSpark className="h-7 w-7 text-[var(--color-sky-ink)] dark:text-[var(--color-sky)]" />
          {t.assistant.title}
        </h1>
        <p className="text-muted">{t.assistant.subtitle}</p>
      </header>

      {turns.length === 0 && (
        <section aria-labelledby={`${id}-ex`} className="space-y-2">
          <h2 id={`${id}-ex`} className="text-sm font-semibold text-muted">
            {t.assistant.examples}
          </h2>
          <div className="flex flex-col gap-2">
            {[t.assistant.ex1, t.assistant.ex2, t.assistant.ex3].map((ex) => (
              <button key={ex} className="chip !justify-start !rounded-2xl !py-3 text-start" onClick={() => send(ex)}>
                {ex}
              </button>
            ))}
          </div>
        </section>
      )}

      <ol className="space-y-4" aria-live="polite">
        {turns.map((m, i) => (
          <li key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            {m.role === "user" ? (
              <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-ee-md bg-[var(--color-navy)] px-4 py-2.5 text-white dark:bg-[var(--color-sky)] dark:text-[var(--color-navy)]">{m.content}</p>
            ) : (
              <div className="space-y-3">
                <div className="card space-y-2 rounded-ss-md p-4">
                  {m.reply && (
                    <span className="badge surface-2 text-muted">{m.reply.mode === "llm" ? t.assistant.grounded : t.assistant.ruleBased}</span>
                  )}
                  <p className="whitespace-pre-line leading-relaxed" dir="auto">
                    {m.content}
                  </p>
                </div>
                {m.reply?.searches.map((s, j) => (
                  <section key={j} className="space-y-2 ps-2">
                    <ProviderStatus providers={s.providers} />
                    {s.offers.slice(0, 3).map((o) => (
                      <OfferCard key={o.id} offer={o} />
                    ))}
                    <Link className="link text-sm" href={`/${locale}/search?${s.link}`}>
                      {t.assistant.openSearch} ({s.total})
                    </Link>
                  </section>
                ))}
              </div>
            )}
          </li>
        ))}
        {busy && (
          <li className="card flex items-center gap-3 p-4 text-muted" role="status">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--color-sky)]" />
            {t.assistant.thinking}
          </li>
        )}
      </ol>
      <div ref={endRef} />

      <form
        className="sticky bottom-20 z-10 flex gap-2 rounded-full bg-[var(--bg)] py-2 md:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <label htmlFor={`${id}-q`} className="sr-only">
          {t.assistant.placeholder}
        </label>
        <input id={`${id}-q`} className="input" maxLength={2000} placeholder={t.assistant.placeholder} value={text} onChange={(e) => setText(e.target.value)} dir="auto" />
        <button className="btn btn-primary shrink-0" type="submit" disabled={busy || !text.trim()}>
          {t.assistant.send}
        </button>
      </form>
      <p className="text-center text-xs text-muted">{t.assistant.disclaimer}</p>
    </div>
  );
}
