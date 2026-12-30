// Calls the FastAPI backend only. The frontend never talks directly to the AI
// provider or Microsoft Graph, and holds no persisted credentials.
import type {
  AIResult,
  ComposeEmailResponse,
  DraftReplyResponse,
  SummaryResponse,
} from "../types/ai";
import type { MessagesResponse, OutlookStatus } from "../types/mail";

export interface SummarizeResponse {
  mode: "ai" | "fallback";
  provider: string;
  used_history: boolean;
  notice?: string | null;
  summary: SummaryResponse | null;
  draft: DraftReplyResponse | null;
  compose?: ComposeEmailResponse | null;
}

export interface EmailContext {
  subject: string;
  sender: { name: string; address: string };
  body_text: string;
  conversation_id?: string | null;
  message_id?: string | null;
}

export type ErrorCode =
  | "ai_not_configured"
  | "upstream_error"
  | "rate_limited"
  | "invalid_ai_response"
  | "input_too_large"
  | "email_not_found"
  | "network_error"
  | "unknown";

export class ApiError extends Error {
  readonly code: ErrorCode;

  constructor(message: string, code: ErrorCode = "unknown") {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError("Cannot reach the assistant backend. Is the backend running?", "network_error");
  }

  if (response.ok) return (await response.json()) as T;

  const body = await response.json().catch(() => null);
  const code = (body?.error?.code ?? "unknown") as ErrorCode;
  const message =
    body?.error?.message ??
    (typeof body?.detail === "string" ? body.detail : body?.detail?.message) ??
    "Request failed.";
  throw new ApiError(message, code);
}

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export async function summarizeEmail(
  email: EmailContext,
  includeHistory: boolean,
  signal?: AbortSignal,
): Promise<SummarizeResponse> {
  return post("/api/ai/summarize", { email, include_history: includeHistory }, signal);
}

export interface BatchSummaryStep {
  chunk: number;
  email_count: number;
  summary: string;
}

export interface BatchSummarizeResponse {
  mode: "ai" | "fallback";
  provider: string;
  total_emails: number;
  chunks_processed: number;
  batch_summaries: BatchSummaryStep[];
  summary: SummaryResponse;
  notice?: string | null;
}

export async function summarizeBatch(
  emails: EmailContext[],
  options?: { chunk_size?: number; chunk_max_chars?: number },
  signal?: AbortSignal,
): Promise<BatchSummarizeResponse> {
  return post(
    "/api/ai/summarize-batch",
    { emails, ...options },
    signal,
  );
}

export interface RagStatus {
  backend: string;
  embedding_model: string;
  indexed_chunks: number;
  indexed_emails: number;
  dimension: number | null;
  storage_path: string;
}

export interface RagAskResponse {
  mode: "ai" | "fallback" | "empty";
  answer: string;
  sources: string[];
  notice?: string | null;
  matches: {
    message_id: string;
    subject: string;
    sender_name: string;
    score: number;
    snippet: string;
  }[];
}

export async function getRagStatus(): Promise<RagStatus> {
  return request<RagStatus>("/api/rag/status");
}

export async function indexEmailsRag(emails: EmailContext[]): Promise<RagStatus> {
  return post<RagStatus>("/api/rag/index", { emails });
}

export async function clearRagIndex(): Promise<RagStatus> {
  return request<RagStatus>("/api/rag/index", { method: "DELETE" });
}

export async function askEmailsRag(question: string, top_k?: number): Promise<RagAskResponse> {
  return post<RagAskResponse>("/api/rag/ask", { question, top_k });
}

export async function draftReply(
  email: EmailContext,
  includeHistory: boolean,
  signal?: AbortSignal,
  userName?: string | null,
): Promise<SummarizeResponse> {
  return post(
    "/api/ai/draft-reply",
    { email, include_history: includeHistory, user_name: userName || undefined },
    signal,
  );
}

export interface SendReplyPayload {
  message_id: string;
  body: string;
  mode: "reply" | "reply_all" | "forward";
  to_addresses?: string[];
  draft_id?: string | null;
}

export interface SendReplyResult {
  sent: boolean;
  mode: string;
  message: string;
}

export async function sendReply(payload: SendReplyPayload): Promise<SendReplyResult> {
  return post<SendReplyResult>("/api/outlook/reply", payload);
}

export interface SendMailPayload {
  subject: string;
  body: string;
  to_addresses: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  draft_id?: string | null;
}

export async function sendNewMail(
  payload: SendMailPayload,
): Promise<{ sent: boolean; message: string }> {
  return post<{ sent: boolean; message: string }>("/api/outlook/send", payload);
}

export async function composeWithAi(payload: {
  prompt: string;
  to_addresses?: string[];
  subject_hint?: string;
  user_name?: string | null;
}): Promise<SummarizeResponse> {
  return post<SummarizeResponse>("/api/ai/compose", payload);
}

export async function getStatus(): Promise<OutlookStatus> {
  return request<OutlookStatus>("/api/outlook/status");
}

export async function getFolderCounts(): Promise<{
  source: "graph" | "sample";
  counts: Record<string, number>;
}> {
  return request("/api/outlook/folders");
}

export interface SaveDraftResult {
  saved: boolean;
  source: "graph" | "sample";
  draft_id: string | null;
  message: string;
}

export async function saveReplyDraft(payload: {
  message_id: string;
  body: string;
  subject?: string;
  to_address?: string;
  to_name?: string;
  mode?: "reply" | "reply_all";
  draft_id?: string | null;
}): Promise<SaveDraftResult> {
  return post<SaveDraftResult>("/api/outlook/drafts/reply", payload);
}

export async function saveNewDraft(payload: {
  subject: string;
  body: string;
  to_addresses: string[];
  cc_addresses?: string[];
  bcc_addresses?: string[];
  draft_id?: string | null;
}): Promise<SaveDraftResult> {
  return post<SaveDraftResult>("/api/outlook/drafts/new", payload);
}

export async function saveGraphConfig(payload: {
  access_token?: string;
  messages_url?: string;
}): Promise<OutlookStatus> {
  return post<OutlookStatus>("/api/outlook/config", payload);
}

export async function clearGraphConfig(): Promise<OutlookStatus> {
  return request<OutlookStatus>("/api/outlook/config", { method: "DELETE" });
}

export async function getMessages(params: {
  folder?: string;
  top?: number;
  search?: string;
}): Promise<MessagesResponse> {
  const qs = new URLSearchParams();
  if (params.folder) qs.set("folder", params.folder);
  if (params.top) qs.set("top", String(params.top));
  if (params.search?.trim()) qs.set("search", params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<MessagesResponse>(`/api/outlook/messages${suffix}`);
}

export function isFallback(result: { mode: string }): boolean {
  return result.mode === "fallback";
}

export type { AIResult };
