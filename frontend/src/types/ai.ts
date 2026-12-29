export interface SummaryResponse {
  summary: string;
  key_points: string[];
  action_items: string[];
  deadlines: string[];
}

export interface DraftReplyResponse {
  body: string;
  action_items: string[];
}

export interface ComposeEmailResponse {
  subject: string;
  body: string;
}

export interface AIResult {
  mode: "ai" | "fallback";
  provider: string;
  used_history?: boolean;
  notice?: string | null;
  summary: SummaryResponse | null;
  draft: DraftReplyResponse | null;
  compose?: ComposeEmailResponse | null;
}
