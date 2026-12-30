import { useCallback, useEffect, useState } from "react";
import {
  askEmailsRag,
  clearRagIndex,
  getRagStatus,
  indexEmailsRag,
  type EmailContext,
  type RagAskResponse,
  type RagStatus,
} from "../services/api";
import { SearchIcon, TrashIcon } from "./Icons";

interface Props {
  loadedEmails: EmailContext[];
}

export function RagView({ loadedEmails }: Props) {
  const [status, setStatus] = useState<RagStatus | null>(null);
  const [question, setQuestion] = useState("");
  const [indexing, setIndexing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<RagAskResponse | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await getRagStatus());
    } catch {
      // Non-fatal.
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const handleIndex = async () => {
    if (loadedEmails.length === 0) return;
    setIndexing(true);
    setError(null);
    setNotice(null);
    try {
      const next = await indexEmailsRag(loadedEmails);
      setStatus(next);
      setNotice(`Ready to search ${next.indexed_emails} email(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not index emails.");
    } finally {
      setIndexing(false);
    }
  };

  const handleClear = async () => {
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const next = await clearRagIndex();
      setStatus(next);
      setNotice("Cleared saved mail search.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear index.");
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      setResult(await askEmailsRag(question.trim(), 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search indexed emails.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-3 p-3">
      <div className="rounded-md border border-gray-200 bg-[#fafafa] p-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-gray-800">Mail Search</span>
          <span className="text-gray-500">
            {status ? `${status.indexed_emails} emails ready` : "…"}
          </span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <button
            type="button"
            onClick={() => void handleIndex()}
            disabled={indexing || loadedEmails.length === 0}
            className="flex-1 rounded bg-[#0f6cbd] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#115ea3] disabled:opacity-50"
          >
            {indexing ? "Preparing…" : `Update emails (${loadedEmails.length})`}
          </button>
          <button
            type="button"
            onClick={() => void handleClear()}
            disabled={!status || status.indexed_chunks === 0}
            className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-[11px] text-gray-700 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            title="Clear saved mail search"
          >
            <TrashIcon size={12} />
            Clear
          </button>
        </div>
      </div>

      <form onSubmit={(e) => void handleAsk(e)} className="flex gap-1.5">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask across indexed emails…"
          className="flex-1 rounded-md border border-gray-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
        />
        <button
          type="submit"
          disabled={asking || !question.trim()}
          className="inline-flex items-center gap-1 rounded-md bg-[#0f6cbd] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115ea3] disabled:opacity-50"
        >
          <SearchIcon size={13} />
          {asking ? "…" : "Ask"}
        </button>
      </form>

      {error && <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      {notice && <p className="rounded-md bg-blue-50 p-2 text-[11px] text-[#0f548c]">{notice}</p>}

      {indexing && (
        <div className="space-y-2 rounded-md border border-blue-100 bg-blue-50/50 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0f6cbd]">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#0f6cbd] border-t-transparent" />
            Embedding &amp; preparing emails…
          </div>
          <div className="h-2.5 w-4/5 animate-pulse rounded bg-blue-100" />
        </div>
      )}

      {asking && (
        <div className="space-y-2.5 rounded-md border border-blue-100 bg-blue-50/40 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-[#0f6cbd]">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#0f6cbd] border-t-transparent" />
            <span>AI is thinking…</span>
            <span className="inline-flex gap-0.5">
              <span className="h-1 w-1 animate-bounce rounded-full bg-[#0f6cbd] [animation-delay:0ms]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-[#0f6cbd] [animation-delay:150ms]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-[#0f6cbd] [animation-delay:300ms]" />
            </span>
          </div>
          <div className="h-3 w-full animate-pulse rounded bg-blue-100/80" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-blue-100/80" />
          <div className="h-3 w-3/5 animate-pulse rounded bg-blue-100/80" />
        </div>
      )}

      {result && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                result.mode === "ai"
                  ? "bg-blue-50 text-[#0f6cbd]"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {result.mode === "ai" ? "AI" : result.mode === "empty" ? "No emails ready" : "Top match"}
            </span>
          </div>
          {result.notice && (
            <p className="rounded-md bg-amber-50 p-2 text-[11px] text-amber-900">{result.notice}</p>
          )}
          <div className="rounded-md border border-gray-200 bg-gray-50/70 p-2.5 text-xs leading-relaxed text-gray-800">
            {result.answer}
          </div>
          {result.matches.length > 0 && (
            <details open>
              <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                Sources ({result.matches.length})
              </summary>
              <ul className="mt-1.5 space-y-1.5">
                {result.matches.map((m, i) => (
                  <li
                    key={`${m.message_id}-${i}`}
                    className="rounded border border-gray-200 bg-white p-2 text-[11px]"
                  >
                    <div className="truncate font-medium text-gray-800">{m.subject}</div>
                    <p className="mt-0.5 line-clamp-2 text-gray-500">{m.snippet}</p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
