"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { DocumentText, SourceCitation } from "@/lib/types";

function normalise(s: string) {
  return s.toLowerCase().replace(/[«»"“”']/g, "").replace(/\s+/g, " ").trim();
}

function Highlighted({ text, quote }: { text: string; quote: string }) {
  // Best-effort highlight on whitespace-normalised text.
  const flat = text.replace(/\s+/g, " ");
  const q = normalise(quote);
  const idx = flat.toLowerCase().replace(/[«»"“”']/g, " ").indexOf(q.slice(0, 40));
  if (idx < 0 || !q) return <>{flat}</>;
  const end = Math.min(flat.length, idx + q.length);
  return (
    <>
      {flat.slice(0, idx)}
      <mark className="rounded bg-yellow-200 px-0.5" data-highlight>
        {flat.slice(idx, end)}
      </mark>
      {flat.slice(end)}
    </>
  );
}

export function SourceViewer({
  caseId,
  source,
  onClose,
}: {
  caseId: string;
  source: SourceCitation | null;
  onClose: () => void;
}) {
  const [doc, setDoc] = useState<DocumentText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!source) return;
    ref.current?.showModal();
    setDoc(null);
    setError(null);
    api
      .getDocumentText(caseId, source.document_id)
      .then(setDoc)
      .catch((e: Error) => setError(e.message));
  }, [caseId, source]);

  useEffect(() => {
    document.querySelector("[data-highlight]")?.scrollIntoView({ block: "center" });
  }, [doc]);

  if (!source) return null;
  const page = doc?.pages.find((p) => p.number === source.page);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-full max-w-3xl rounded-xl p-0 shadow-2xl backdrop:bg-slate-900/50"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <div>
          <p className="font-semibold">{source.document_name}</p>
          <p className="text-sm text-slate-500">Side {source.page} · personnummer og kontonummer er skjult</p>
        </div>
        <button onClick={() => ref.current?.close()} className="rounded-md px-3 py-1 text-sm hover:bg-slate-100">
          Lukk
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-5 py-4 text-sm leading-relaxed whitespace-pre-wrap">
        {error && <p className="text-rose-700">{error}</p>}
        {!doc && !error && <p className="text-slate-500">Laster …</p>}
        {doc && !page && <p className="text-slate-500">Fant ikke siden.</p>}
        {page && <Highlighted text={page.text} quote={source.quote} />}
        {page?.ocr && (
          <p className="mt-4 text-xs text-amber-800">Teksten på denne siden er lest med OCR og kan inneholde feil.</p>
        )}
      </div>
    </dialog>
  );
}
