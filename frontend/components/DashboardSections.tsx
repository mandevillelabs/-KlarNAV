"use client";

import type { ReactNode } from "react";
import type { Action, Dashboard, Deadline, MissingDocument, NextStep, Risk, TimelineEntry } from "@/lib/types";
import { DOC_TYPE_LABEL, daysLabel, formatDate } from "@/lib/format";
import { BasisTag, ConfidenceBadge, UrgencyBadge } from "./Badges";
import { Sources } from "./Sources";

export function Card({ title, subtitle, children, id }: { title: string; subtitle?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>;
}

const STATUS_STYLE: Record<string, string> = {
  documentation_requested: "border-amber-300 bg-amber-50",
  appeal_deadline_approaching: "border-orange-300 bg-orange-50",
  benefit_denied: "border-rose-300 bg-rose-50",
  benefit_stopped: "border-rose-300 bg-rose-50",
  benefit_approved: "border-emerald-300 bg-emerald-50",
  benefit_partially_approved: "border-emerald-300 bg-emerald-50",
};

export function StatusHero({ d }: { d: Dashboard }) {
  const next = d.deadlines.find((x) => x.urgency !== "overdue" && x.date);
  return (
    <section className={`rounded-2xl border-2 p-6 ${STATUS_STYLE[d.status.code] ?? "border-slate-200 bg-white"}`}>
      <p className="text-sm font-medium uppercase tracking-wide text-slate-600">Nåværende status</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{d.status.label}</h1>
        <ConfidenceBadge value={d.status.confidence} />
      </div>
      <p className="mt-2 text-slate-700">{d.status.explanation}</p>
      <Sources sources={d.status.sources} />
      {next && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-white/70 p-3">
          <span className="text-sm font-medium">Neste frist:</span>
          <span className="font-semibold">{formatDate(next.date)}</span>
          <UrgencyBadge urgency={next.urgency} label={daysLabel(next.days_remaining)} />
          <span className="text-sm text-slate-600">– {next.description}</span>
        </div>
      )}
    </section>
  );
}

export function Summary({ d }: { d: Dashboard }) {
  return (
    <Card title="Oppsummering" subtitle="Skrevet av KlarNAV på grunnlag av dokumentene dine">
      {d.primary_case_type && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">Sakstype:</span> {d.primary_case_type}
          <ConfidenceBadge value={d.primary_case_type_confidence} />
        </p>
      )}
      <p className="leading-relaxed text-slate-800">{d.case_summary}</p>
    </Card>
  );
}

export function Deadlines({ items }: { items: Deadline[] }) {
  return (
    <Card title="Frister" id="frister">
      {!items.length ? (
        <Empty>Fant ingen frister i dokumentene.</Empty>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((x) => (
            <li key={x.key} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{formatDate(x.date)}</span>
                {x.urgency !== "unknown" && <UrgencyBadge urgency={x.urgency} label={x.urgency === "overdue" ? `Passert (${daysLabel(x.days_remaining)})` : daysLabel(x.days_remaining)} />}
                {x.is_estimated && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700" title="Datoen er regnet ut fra en regel i brevet - sjekk selv">
                    Beregnet dato
                  </span>
                )}
                <ConfidenceBadge value={x.confidence} />
                {x.detected_by === "rule" && <span className="text-xs text-slate-500">Funnet automatisk i teksten – kontroller</span>}
              </div>
              <p className="mt-1 text-slate-800">{x.description}</p>
              {x.relative_description && <p className="text-sm text-slate-600">Regel i brevet: {x.relative_description}</p>}
              {x.consequence && <p className="text-sm text-rose-800">Hvis fristen ikke overholdes: {x.consequence}</p>}
              <Sources sources={x.sources} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function Actions({ items, onToggle }: { items: Action[]; onToggle: (a: Action, done: boolean) => void }) {
  const open = items.filter((a) => !a.done);
  const done = items.filter((a) => a.done);
  return (
    <Card title="Dette må du gjøre" subtitle={`${open.length} åpne oppgaver`} id="oppgaver">
      {!items.length ? (
        <Empty>Ingen oppgaver funnet.</Empty>
      ) : (
        <ul className="space-y-3">
          {[...open, ...done].map((a) => (
            <li key={a.key} className={`rounded-xl border p-3 ${a.done ? "border-slate-100 bg-slate-50 opacity-70" : "border-slate-200"}`}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={a.done}
                  onChange={(e) => onToggle(a, e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-brand-600"
                />
                <span className="flex-1">
                  <span className={`font-medium ${a.done ? "line-through" : ""}`}>{a.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    {a.priority === "high" && !a.done && <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-semibold text-rose-800">Viktig</span>}
                    {a.deadline_date && <span className="text-xs font-medium text-slate-700">Frist {formatDate(a.deadline_date)}</span>}
                    <BasisTag value={a.basis} />
                    <ConfidenceBadge value={a.confidence} />
                  </span>
                  {a.description && <span className="mt-1 block text-sm text-slate-600">{a.description}</span>}
                </span>
              </label>
              <div className="pl-8">
                <Sources sources={a.sources} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function MissingDocs({ items }: { items: MissingDocument[] }) {
  return (
    <Card title="Manglende dokumentasjon">
      {!items.length ? (
        <Empty>Dokumentene viser ikke at noe mangler.</Empty>
      ) : (
        <ul className="space-y-3">
          {items.map((m) => (
            <li key={m.key} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{m.name}</span>
                {m.requested_by_nav && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-xs font-semibold text-sky-900">Etterspurt av NAV</span>}
                {m.deadline_date && <span className="text-xs font-medium">Frist {formatDate(m.deadline_date)}</span>}
                <BasisTag value={m.basis} />
                <ConfidenceBadge value={m.confidence} />
              </div>
              <p className="mt-1 text-sm text-slate-600">{m.why_needed}</p>
              <Sources sources={m.sources} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function NextSteps({ items }: { items: NextStep[] }) {
  return (
    <Card title="Neste steg" subtitle="I prioritert rekkefølge">
      {!items.length ? (
        <Empty>Ingen forslag.</Empty>
      ) : (
        <ol className="space-y-3">
          {items.map((s) => (
            <li key={s.key} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {s.order}
              </span>
              <div className="flex-1">
                <p className="font-medium">{s.title}</p>
                <p className="text-sm text-slate-600">{s.rationale}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  <BasisTag value={s.basis} />
                  <ConfidenceBadge value={s.confidence} />
                </div>
                <Sources sources={s.sources} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function Risks({ items }: { items: Risk[] }) {
  const sev = { high: "border-l-rose-500", medium: "border-l-amber-500", low: "border-l-slate-300" } as const;
  return (
    <Card title="Risiko og ting å følge med på">
      {!items.length ? (
        <Empty>Ingen særlige risikoer funnet.</Empty>
      ) : (
        <ul className="space-y-3">
          {items.map((r) => (
            <li key={r.key} className={`rounded-r-xl border border-l-4 border-slate-200 p-3 ${sev[r.severity]}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{r.title}</span>
                <BasisTag value={r.basis} />
                <ConfidenceBadge value={r.confidence} />
              </div>
              <p className="mt-1 text-sm text-slate-700">{r.description}</p>
              <Sources sources={r.sources} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const KIND_ICON: Record<TimelineEntry["kind"], string> = {
  document: "📄",
  event: "•",
  decision: "⚖️",
  deadline: "⏰",
  action: "✔",
};

export function Timeline({ items }: { items: TimelineEntry[] }) {
  return (
    <Card title="Tidslinje" subtitle="Hendelser hentet fra dokumentene, i rekkefølge">
      {!items.length ? (
        <Empty>Ingen datoer funnet.</Empty>
      ) : (
        <ol className="relative ml-3 border-l-2 border-slate-200">
          {items.map((t) => (
            <li key={t.key} className="mb-5 ml-5 last:mb-0">
              <span
                className={`absolute -left-[13px] flex h-6 w-6 items-center justify-center rounded-full text-xs ring-4 ring-white ${
                  t.is_future ? "bg-amber-100" : "bg-brand-100"
                }`}
                aria-hidden
              >
                {KIND_ICON[t.kind]}
              </span>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {formatDate(t.date)} {t.is_future && <span className="text-amber-700">· kommende</span>}
              </p>
              <p className="font-medium text-slate-900">{t.title}</p>
              {t.kind === "document" && t.event_type && (
                <p className="text-xs text-slate-500">{DOC_TYPE_LABEL[t.event_type] ?? t.event_type}</p>
              )}
              {t.sources.length > 0 && <Sources sources={t.sources} />}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function Questions({ d }: { d: Dashboard }) {
  if (!d.questions_to_ask_nav.length && !d.limitations.length) return null;
  return (
    <Card title="Uklarheter" subtitle="Det KlarNAV ikke kunne fastslå – og spørsmål du kan stille NAV">
      {d.questions_to_ask_nav.length > 0 && (
        <>
          <h3 className="text-sm font-semibold">Spørsmål du kan stille NAV</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {d.questions_to_ask_nav.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
        </>
      )}
      {d.limitations.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">Begrensninger i analysen</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {d.limitations.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
        </>
      )}
    </Card>
  );
}
