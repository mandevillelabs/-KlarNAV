"use client";

import { createContext, useContext } from "react";
import type { SourceCitation } from "@/lib/types";

export const SourceViewerContext = createContext<(s: SourceCitation) => void>(() => {});

export function Sources({ sources }: { sources: SourceCitation[] }) {
  const open = useContext(SourceViewerContext);
  if (!sources.length) return <p className="mt-2 text-xs text-slate-500">Ingen kilde i dokumentene.</p>;
  return (
    <details className="group mt-2">
      <summary className="cursor-pointer text-xs font-medium text-brand-700 hover:underline">
        Kilde{sources.length > 1 ? `r (${sources.length})` : ""}
      </summary>
      <ul className="mt-2 space-y-2">
        {sources.map((s, i) => (
          <li key={i} className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs">
            <blockquote className="italic text-slate-700">«{s.quote}»</blockquote>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-500">
              <button type="button" onClick={() => open(s)} className="font-medium text-brand-700 hover:underline">
                {s.document_name}, side {s.page} →
              </button>
              {!s.verified && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900" title="Sitatet ble ikke funnet ordrett i teksten">
                  ⚠ Sitat ikke bekreftet
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
