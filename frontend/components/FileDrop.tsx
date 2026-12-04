"use client";

import { useRef, useState } from "react";

const MAX_MB = 20;

export function FileDrop({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);

  function add(list: FileList | null) {
    if (!list) return;
    const incoming = Array.from(list);
    const pdfs = incoming.filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    const ok = pdfs.filter((f) => f.size <= MAX_MB * 1024 * 1024);
    const skipped = incoming.length - ok.length;
    setWarning(skipped ? `${skipped} fil(er) ble hoppet over (kun PDF, maks ${MAX_MB} MB).` : null);
    const names = new Set(files.map((f) => f.name + f.size));
    onChange([...files, ...ok.filter((f) => !names.has(f.name + f.size))].slice(0, 10));
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          over ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-white hover:border-brand-600"
        }`}
      >
        <span className="text-4xl" aria-hidden>📄</span>
        <p className="mt-2 font-medium">Dra PDF-filene hit, eller klikk for å velge</p>
        <p className="text-sm text-slate-500">Vedtak, brev, forespørsler, legeerklæringer · maks 10 filer à {MAX_MB} MB</p>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {warning && <p className="mt-2 text-sm text-amber-800">{warning}</p>}
      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {files.map((f, i) => (
            <li key={f.name + i} className="flex items-center justify-between px-4 py-2 text-sm">
              <span className="truncate">{f.name}</span>
              <span className="flex items-center gap-3 text-slate-500">
                {(f.size / 1024 / 1024).toFixed(1)} MB
                <button
                  type="button"
                  onClick={() => onChange(files.filter((_, j) => j !== i))}
                  className="text-rose-700 hover:underline"
                  aria-label={`Fjern ${f.name}`}
                >
                  Fjern
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
