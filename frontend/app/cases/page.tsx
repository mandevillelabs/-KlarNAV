"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { CaseSummary } from "@/lib/types";

const STATUS: Record<string, string> = {
  pending: "Venter",
  processing: "Analyseres …",
  ready: "Klar",
  failed: "Feilet",
};

export default function CasesPage() {
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listCases().then(setCases).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Mine saker</h1>
        <Link href="/" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          + Ny sak
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-500">Sakene er bare lagret for denne nettleseren.</p>
      {error && <p className="mt-4 text-rose-700">{error}</p>}
      {cases && !cases.length && <p className="mt-6 text-slate-600">Du har ingen saker ennå.</p>}
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {cases?.map((c) => (
          <li key={c.id}>
            <Link href={`/cases/${c.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-600">
              <p className="font-semibold">{c.title ?? "Sak uten tittel"}</p>
              <p className="mt-1 text-sm text-slate-600">
                {c.document_count} dokument{c.document_count === 1 ? "" : "er"} · {STATUS[c.status]}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Opprettet {formatDate(c.created_at)} · slettes {formatDate(c.expires_at)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
