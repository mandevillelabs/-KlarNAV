// Mirrors services/core/schemas.py (Dashboard) and backend/app/schemas.py.

export type Confidence = "high" | "medium" | "low";
export type Basis = "documented" | "suggestion";
export type CaseStatus = "pending" | "processing" | "ready" | "failed";

export interface SourceCitation {
  document_id: string;
  document_name: string;
  page: number;
  quote: string;
  verified: boolean;
}

interface Cited {
  key: string;
  confidence: Confidence;
  sources: SourceCitation[];
}

export interface Deadline extends Cited {
  date: string | null;
  description: string;
  consequence: string | null;
  is_estimated: boolean;
  relative_description: string | null;
  days_remaining: number | null;
  urgency: "overdue" | "urgent" | "soon" | "later" | "unknown";
  detected_by: "ai" | "rule" | "ai+rule";
  basis: Basis;
}

export interface TimelineEntry extends Cited {
  date: string | null;
  title: string;
  kind: "document" | "event" | "decision" | "deadline" | "action";
  event_type: string | null;
  is_future: boolean;
  basis: Basis;
}

export interface Action extends Cited {
  title: string;
  description: string;
  priority: "high" | "medium" | "low";
  priority_rank: number;
  deadline_date: string | null;
  basis: Basis;
  done: boolean;
}

export interface MissingDocument extends Cited {
  name: string;
  why_needed: string;
  requested_by_nav: boolean;
  deadline_date: string | null;
  basis: Basis;
}

export interface NextStep extends Cited {
  order: number;
  title: string;
  rationale: string;
  basis: Basis;
}

export interface Risk extends Cited {
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  basis: Basis;
}

export interface Status {
  code: string;
  label: string;
  explanation: string;
  confidence: Confidence;
  sources: SourceCitation[];
}

export interface DocumentDigest {
  document_id: string;
  document_name: string;
  document_type: string;
  title: string;
  document_date: string | null;
  summary: string;
  decision_outcome: string | null;
}

export interface Dashboard {
  generated_at: string;
  reference_date: string;
  language: string;
  model: string;
  prompt_versions: Record<string, string>;
  case_summary: string;
  primary_case_type: string | null;
  primary_case_type_confidence: Confidence;
  status: Status;
  deadlines: Deadline[];
  timeline: TimelineEntry[];
  open_actions: Action[];
  missing_documents: MissingDocument[];
  next_steps: NextStep[];
  risks: Risk[];
  questions_to_ask_nav: string[];
  limitations: string[];
  documents: DocumentDigest[];
  disclaimer: string;
}

export interface DocumentInfo {
  id: string;
  filename: string;
  page_count: number;
  size_bytes: number;
  used_ocr: boolean;
  redactions: Record<string, number>;
  parse_warnings: string[];
  position: number;
  created_at: string;
}

export interface CaseSummary {
  id: string;
  title: string | null;
  status: CaseStatus;
  domain: string;
  language: string;
  error_message: string | null;
  document_count: number;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

export interface CaseDetail extends CaseSummary {
  documents: DocumentInfo[];
  analysis: {
    id: string;
    status: string;
    model: string | null;
    prompt_versions: Record<string, string>;
    started_at: string;
    finished_at: string | null;
  } | null;
  dashboard: Dashboard | null;
}

export interface UploadResult {
  case: CaseSummary;
  accepted: DocumentInfo[];
  rejected: { filename: string; reason: string }[];
}

export interface DocumentText {
  id: string;
  filename: string;
  pages: { number: number; text: string; ocr: boolean }[];
}
