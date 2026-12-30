import type { DraftReplyResponse, SummaryResponse } from "../types/ai";
import type { OutlookStatus } from "../types/mail";
import type { EmailContext } from "../services/api";
import { DraftView } from "./DraftView";
import { CloseIcon, CopilotLogo, SparkleIcon } from "./Icons";
import { RagView } from "./RagView";
import { SummaryView } from "./SummaryView";

export type AiTab = "summarize" | "reply" | "ask";

interface Props {
  open: boolean;
  width?: number;
  tab: AiTab;
  status: OutlookStatus | null;
  includeHistory: boolean;
  loading: boolean;
  error: string | null;
  notice: string | null;
  usedHistory: boolean | null;
  mode: "ai" | "fallback" | null;
  provider: string | null;
  summary: SummaryResponse | null;
  draft: DraftReplyResponse | null;
  hasSelectedEmail: boolean;
  threadEmailCount?: number;
  loadedEmails?: EmailContext[];
  onClose: () => void;
  onTabChange: (tab: AiTab) => void;
  onToggleHistory: (next: boolean) => void;
  onRun: (tab: AiTab) => void;
  onSummarizeThread?: () => void;
  onInsertDraft: (body: string) => void;
}

export function AiPane({
  open,
  width = 350,
  tab,
  status,
  includeHistory,
  loading,
  error,
  notice,
  usedHistory,
  mode,
  provider,
  summary,
  draft,
  hasSelectedEmail,
  threadEmailCount = 1,
  loadedEmails = [],
  onClose,
  onTabChange,
  onToggleHistory,
  onRun,
  onSummarizeThread,
  onInsertDraft,
}: Props) {
  if (!open) return null;

  return (
    <aside
      style={{ width }}
      className="flex shrink-0 flex-col border-l border-[#e5e5e5] bg-white"
    >
      <div className="flex items-center justify-between border-b border-[#e5e5e5] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <CopilotLogo size={22} />
          <div>
            <h2 className="text-sm font-semibold text-gray-900">AI Assistant</h2>
            {!status?.ai_configured && (
              <p className="text-[11px] text-amber-700">AI not configured (fallback)</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
          aria-label="Close AI pane"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div className="border-b border-[#e5e5e5] px-3 py-2.5">
        <div className="grid grid-cols-3 gap-1 rounded-md bg-[#f3f2f1] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onTabChange("summarize")}
            className={`rounded px-2 py-1.5 font-medium transition ${
              tab === "summarize"
                ? "bg-white text-[#0f6cbd] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Summary
          </button>
          <button
            type="button"
            onClick={() => onTabChange("reply")}
            className={`rounded px-2 py-1.5 font-medium transition ${
              tab === "reply"
                ? "bg-white text-[#0f6cbd] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Draft
          </button>
          <button
            type="button"
            onClick={() => onTabChange("ask")}
            className={`rounded px-2 py-1.5 font-medium transition ${
              tab === "ask"
                ? "bg-white text-[#0f6cbd] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Ask Mail
          </button>
        </div>

        {tab !== "ask" && (
        <>
        <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-[11px] text-gray-600">
          <input
            type="checkbox"
            checked={includeHistory}
            onChange={(e) => onToggleHistory(e.target.checked)}
            disabled={!status?.graph_configured}
            className="mt-0.5 rounded border-gray-300 text-[#0f6cbd] focus:ring-[#0f6cbd]"
          />
          <span>
            <span className="font-medium text-gray-700">Include thread history</span>{" "}
            {!status?.graph_configured && <span className="text-gray-400">(Graph token required)</span>}
            <span className="block text-[10.5px] text-gray-400">
              Adds up to 5 earlier emails from this conversation for extra context.
            </span>
          </span>
        </label>

        {usedHistory !== null && includeHistory && (
          <p className="mt-1.5 text-[10.5px] font-medium text-[#0f6cbd]">
            {usedHistory ? "Included earlier emails from this thread." : "No earlier thread emails found."}
          </p>
        )}

        <button
          type="button"
          onClick={() => onRun(tab)}
          disabled={loading || !hasSelectedEmail}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0f6cbd] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115ea3] disabled:opacity-50"
        >
          <SparkleIcon size={14} />
          {tab === "summarize" ? "Summarize this email" : "Generate draft reply"}
        </button>

        {tab === "summarize" && threadEmailCount > 1 && onSummarizeThread && (
          <button
            type="button"
            onClick={onSummarizeThread}
            disabled={loading}
            className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-[#0f6cbd] bg-white px-3 py-1.5 text-xs font-medium text-[#0f6cbd] hover:bg-[#ebf3fc] disabled:opacity-50"
          >
            Summarize full thread ({threadEmailCount} emails)
          </button>
        )}
        </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === "ask" ? (
          <RagView loadedEmails={loadedEmails} />
        ) : tab === "summarize" ? (
          <SummaryView
            summary={summary}
            notice={notice}
            provider={provider ?? status?.ai_model ?? null}
            mode={mode}
            loading={loading}
            error={error}
          />
        ) : (
          <DraftView
            draft={draft}
            notice={notice}
            provider={provider ?? status?.ai_model ?? null}
            mode={mode}
            loading={loading}
            error={error}
            onInsertDraft={onInsertDraft}
          />
        )}
      </div>
    </aside>
  );
}
