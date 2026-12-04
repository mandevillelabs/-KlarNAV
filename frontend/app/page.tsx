"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDrop } from "@/components/FileDrop";
import { api, ApiError } from "@/lib/api";

export default function Home() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [language, setLanguage] = useState("nb");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejected, setRejected] = useState<{ filename: string; reason: string }[]>([]);

  async function submit() {
    setBusy(true);
    setError(null);
    setRejected([]);
    try {
      const res = await api.createCase(files, language, consent);
      if (res.rejected.length) sessionStorage.setItem(`klarnav.rejected.${res.case.id}`, JSON.stringify(res.rejected));
      router.push(`/cases/${res.case.id}`);
    } catch (e) {
      const err = e as ApiError;
      setError(err.message);
      const details = err.details as { rejected?: { filename: string; reason: string }[] } | undefined;
      if (details?.rejected) setRejected(details.rejected);
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr]">
      <section>
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">
          Fått brev fra NAV?
          <br />
          <span className="text-brand-700">Få oversikt på et par minutter.</span>
        </h1>
        <p className="mt-4 text-lg text-slate-700">
          Last opp vedtak, forespørsler og andre dokumenter. KlarNAV leser dem og viser deg:
        </p>
        <ul className="mt-4 space-y-2 text-slate-700">
          {[
            ["📌", "Hvor saken din står nå"],
            ["⏰", "Hvilke frister som gjelder"],
            ["✅", "Hva du må gjøre – i prioritert rekkefølge"],
            ["📎", "Hvilken dokumentasjon som mangler"],
            ["🔎", "Hvor i brevet hver opplysning står"],
          ].map(([icon, text]) => (
            <li key={text} className="flex gap-3">
              <span aria-hidden>{icon}</span>
              {text}
            </li>
          ))}
        </ul>
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Viktig:</strong> KlarNAV gir oversikt, ikke juridisk rådgivning. Vi vurderer ikke om du har rett til en
          ytelse. Sjekk alltid originaldokumentene, og kontakt NAV ved tvil.
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Last opp dokumenter</h2>
        <div className="mt-4">
          <FileDrop files={files} onChange={setFiles} />
        </div>

        <label className="mt-5 block text-sm font-medium">
          Språk i oversikten
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          >
            <option value="nb">Norsk bokmål</option>
            <option value="nn">Norsk nynorsk</option>
            <option value="en">English</option>
          </select>
        </label>

        <label className="mt-5 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-5 w-5 accent-brand-600"
          />
          <span>
            Jeg forstår at teksten i dokumentene (med fødselsnummer og kontonummer fjernet) sendes til en KI-tjeneste
            (Anthropic Claude) for analyse, og at saken slettes automatisk etter 30 dager.{" "}
            <Link href="/personvern" className="text-brand-700 underline">Les mer</Link>
          </span>
        </label>

        {error && (
          <div role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            {error}
            {rejected.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {rejected.map((r) => <li key={r.filename}>{r.filename}: {r.reason}</li>)}
              </ul>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={!files.length || !consent || busy}
          onClick={submit}
          className="mt-5 w-full rounded-xl bg-brand-600 px-4 py-3 font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {busy ? "Leser dokumentene …" : `Analyser ${files.length || ""} dokument${files.length === 1 ? "" : "er"}`}
        </button>
      </section>
    </div>
  );
}
