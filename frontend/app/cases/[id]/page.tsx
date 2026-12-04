"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Actions,
  Card,
  Deadlines,
  MissingDocs,
  NextSteps,
  Questions,
  Risks,
  StatusHero,
  Summary,
  Timeline,
} from "@/components/DashboardSections";
import { FileDrop } from "@/components/FileDrop";
import { SourceViewer } from "@/components/SourceViewer";
import { SourceViewerContext } from "@/components/Sources";
import { api } from "@/lib/api";
import { DOC_TYPE_LABEL, formatDate } from "@/lib/format";
import type { Action, CaseDetail, SourceCitation } from "@/lib/types";

const POLL_MS = 3000;

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<SourceCitation | null>(null);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    api.getCase(id).then(setData).catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    load();
    const raw = sessionStorage.getItem(`klarnav.rejected.${id}`);
    if (raw) {
      const list = JSON.parse(raw) as { filename: string; reason: string }[];
      setNotice(`Noen filer ble ikke lest: ${list.map((r) => `${r.filename} (${r.reason})`).join("; ")}`);
      sessionStorage.removeItem(`klarnav.rejected.${id}`);
    }
  }, [id, load]);

  useEffect(() => {
    if (data?.status !== "processing") return;
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [data?.status, load]);

  async function toggle(a: Action, done: boolean) {
    setData((d) =>
      d?.dashboard
        ? { ...d, dashboard: { ...d.dashboard, open_actions: d.dashboard.open_actions.map((x) => (x.key === a.key ? { ...x, done } : x)) } }
        : d,
    );
    await api.setActionDone(id, a.key, done).catch(() => load());
  }

  async function addFiles() {
    setBusy(true);
    try {
      const res = await api.addDocuments(id, newFiles);
      setNewFiles([]);
      if (res.rejected.length) setNotice(res.rejected.map((r) => `${r.filename}: ${r.reason}`).join("; "));
      load();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm("Slette saken og alle dokumentene permanent?")) return;
    await api.deleteCase(id);
    router.push("/cases");
  }

  async function retry() {
    await api.reanalyze(id).catch((e: Error) => setNotice(e.message));
    load();
  }

  if (error) return <p className="text-rose-700">{error}</p>;
  if (!data) return <p className="text-slate-500">Laster …</p>;

  const d = data.dashboard;
  const processing = data.status === "processing";

  return (
    <SourceViewerContext.Provider value={setSource}>
      {notice && (
        <div role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {notice}
        </div>
      )}

      {processing && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5" role="status">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" aria-hidden />
          <div>
            <p className="font-semibold">Analyserer {data.documents.length} dokument{data.documents.length === 1 ? "" : "er"} …</p>
            <p className="text-sm text-slate-600">Dette tar vanligvis 1–3 minutter. Du kan la siden stå åpen.</p>
          </div>
        </div>
      )}

      {data.status === "failed" && (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-5">
          <p className="font-semibold text-rose-900">Analysen feilet</p>
          <p className="text-sm text-rose-800">{data.error_message}</p>
          <button onClick={retry} className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white">
            Prøv igjen
          </button>
        </div>
      )}

      {d ? (
        <div className="space-y-6">
          <StatusHero d={d} />
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-6">
              <Summary d={d} />
              <NextSteps items={d.next_steps} />
              <Actions items={d.open_actions} onToggle={toggle} />
              <MissingDocs items={d.missing_documents} />
              <Risks items={d.risks} />
            </div>
            <div className="space-y-6">
              <Deadlines items={d.deadlines} />
              <Timeline items={d.timeline} />
              <Questions d={d} />
            </div>
          </div>
        </div>
      ) : (
        !processing && data.status !== "failed" && <p className="text-slate-600">Ingen analyse ennå.</p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Dokumenter i saken">
          <ul className="divide-y divide-slate-100">
            {data.documents.map((doc) => {
              const digest = d?.documents.find((x) => x.document_id === doc.id);
              return (
                <li key={doc.id} className="py-3 text-sm first:pt-0">
                  <p className="font-medium">
                    D{doc.position}. {digest?.title ?? doc.filename}
                  </p>
                  <p className="text-slate-500">
                    {doc.filename} · {doc.page_count} s.
                    {digest && ` · ${DOC_TYPE_LABEL[digest.document_type] ?? digest.document_type} · ${formatDate(digest.document_date)}`}
                    {doc.used_ocr && " · lest med OCR"}
                  </p>
                  {digest?.summary && <p className="mt-1 text-slate-700">{digest.summary}</p>}
                  {Object.keys(doc.redactions).length > 0 && (
                    <p className="mt-1 text-xs text-emerald-700">🔒 Personnummer/kontonummer skjult før analyse</p>
                  )}
                  {doc.parse_warnings.map((w) => <p key={w} className="text-xs text-amber-800">⚠ {w}</p>)}
                  <button
                    className="mt-1 text-xs text-brand-700 hover:underline"
                    onClick={() => setSource({ document_id: doc.id, document_name: doc.filename, page: 1, quote: "", verified: true })}
                  >
                    Vis tekst
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Har du fått nye brev?" subtitle="Legg dem til, så oppdateres oversikten">
          <FileDrop files={newFiles} onChange={setNewFiles} />
          <button
            disabled={!newFiles.length || busy || processing}
            onClick={addFiles}
            className="mt-3 w-full rounded-xl bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:bg-slate-300"
          >
            {busy ? "Leser …" : "Legg til og oppdater"}
          </button>
        </Card>
      </div>

      {d && (
        <aside className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          <p className="font-semibold text-slate-800">Om denne analysen</p>
          <p className="mt-1">{d.disclaimer}</p>
          <p className="mt-2 text-xs">
            <strong>📄 Fra dokumentet</strong> = står i brevene dine (klikk «Kilde» for sitat og side).{" "}
            <strong>💡 KI-forslag</strong> = KlarNAVs eget forslag. Sikkerhet viser hvor tydelig dokumentene er; sitater som ikke kunne
            bekreftes ordrett er merket ⚠ og har fått lavere sikkerhet.
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Laget {formatDate(d.generated_at)} · modell {d.model} · prompt {Object.values(d.prompt_versions).join(", ")} · saken slettes automatisk{" "}
            {formatDate(data.expires_at)}
          </p>
        </aside>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button onClick={retry} disabled={processing} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
          Analyser på nytt
        </button>
        <button onClick={remove} className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm text-rose-700 hover:bg-rose-50">
          Slett saken permanent
        </button>
      </div>

      <SourceViewer caseId={id} source={source} onClose={() => setSource(null)} />
    </SourceViewerContext.Provider>
  );
}
