import type { Basis, Confidence } from "@/lib/types";

const CONF: Record<Confidence, { label: string; cls: string; dots: number }> = {
  high: { label: "Høy sikkerhet", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", dots: 3 },
  medium: { label: "Middels sikkerhet", cls: "bg-amber-50 text-amber-800 ring-amber-200", dots: 2 },
  low: { label: "Lav sikkerhet", cls: "bg-rose-50 text-rose-800 ring-rose-200", dots: 1 },
};

export function ConfidenceBadge({ value }: { value: Confidence }) {
  const c = CONF[value];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${c.cls}`}
      title="Hvor sikker KlarNAV er på at dette stemmer med dokumentene"
    >
      <span aria-hidden className="tracking-tighter">
        {"●".repeat(c.dots)}
        {"○".repeat(3 - c.dots)}
      </span>
      {c.label}
    </span>
  );
}

export function BasisTag({ value }: { value: Basis }) {
  return value === "documented" ? (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-inset ring-sky-200"
      title="Står i dokumentene du lastet opp"
    >
      📄 Fra dokumentet
    </span>
  ) : (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-800 ring-1 ring-inset ring-violet-200"
      title="Forslag laget av KlarNAV - står ikke i dokumentene"
    >
      💡 KI-forslag
    </span>
  );
}

export function UrgencyBadge({ urgency, label }: { urgency: string; label: string }) {
  const cls =
    urgency === "overdue"
      ? "bg-rose-600 text-white"
      : urgency === "urgent"
        ? "bg-orange-500 text-white"
        : urgency === "soon"
          ? "bg-amber-100 text-amber-900"
          : "bg-slate-100 text-slate-700";
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}
