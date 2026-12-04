import { getOwnerToken } from "./owner";
import type { CaseDetail, CaseSummary, DocumentText, UploadResult } from "./types";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), "X-Owner-Token": getOwnerToken() },
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `Noe gikk galt (${res.status}).`;
    let details: unknown;
    try {
      const body = await res.json();
      details = body.detail;
      if (typeof body.detail === "string") message = body.detail;
      else if (body.detail?.message) message = body.detail.message;
    } catch {
      /* ignore non-JSON */
    }
    throw new ApiError(res.status, message, details);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  createCase(files: File[], language: string, consent: boolean) {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    form.append("language", language);
    form.append("consent", String(consent));
    return request<UploadResult>("/api/cases", { method: "POST", body: form });
  },
  addDocuments(caseId: string, files: File[]) {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    return request<UploadResult>(`/api/cases/${caseId}/documents`, { method: "POST", body: form });
  },
  listCases: () => request<CaseSummary[]>("/api/cases"),
  getCase: (id: string) => request<CaseDetail>(`/api/cases/${id}`),
  reanalyze: (id: string) => request<CaseSummary>(`/api/cases/${id}/analyze`, { method: "POST" }),
  deleteCase: (id: string) => request<void>(`/api/cases/${id}`, { method: "DELETE" }),
  deleteDocument: (id: string, docId: string) =>
    request<void>(`/api/cases/${id}/documents/${docId}`, { method: "DELETE" }),
  getDocumentText: (id: string, docId: string) => request<DocumentText>(`/api/cases/${id}/documents/${docId}`),
  setActionDone: (id: string, key: string, done: boolean) =>
    request<{ action_key: string; done: boolean }>(`/api/cases/${id}/actions/${key}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done }),
    }),
};
