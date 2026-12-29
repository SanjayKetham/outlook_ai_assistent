import { useEffect, useState } from "react";
import type { DraftReplyResponse } from "../types/ai";
import { CopyIcon, ReplyIcon } from "./Icons";

interface Props {
  draft: DraftReplyResponse | null;
  notice?: string | null;
  provider?: string | null;
  mode?: "ai" | "fallback" | null;
  loading: boolean;
  error: string | null;
  onInsertDraft: (body: string) => void;
}

export function DraftView({
  draft,
  notice,
  mode,
  loading,
  error,
  onInsertDraft,
}: Props) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setText(draft?.body ?? "");
    setStatus(null);
  }, [draft]);

  if (loading) {
    return (
      <div className="space-y-2.5 p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0f6cbd]">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#0f6cbd] border-t-transparent" />
          Drafting reply with AI…
        </div>
        <div className="h-28 w-full animate-pulse rounded bg-gray-100" />
      </div>
    );
  }
  if (error) {
    return <p className="m-3 rounded-md bg-red-50 p-2.5 text-xs text-red-700">{error}</p>;
  }
  if (!draft) {
    return (
      <p className="p-3 text-xs text-gray-500">
        Click <strong>Generate Draft Reply</strong> to create an editable reply. Nothing is ever sent automatically.
      </p>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied draft to clipboard.");
    } catch {
      setStatus("Could not copy automatically — select text and copy.");
    }
  };

  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span
          className={`rounded-full px-2 py-0.5 font-medium ${
            mode === "ai"
              ? "bg-blue-50 text-[#0f6cbd]"
              : "bg-amber-50 text-amber-800"
          }`}
        >
          {mode === "ai" ? "AI" : "Rule-based fallback"}
        </span>
      </div>

      {notice && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{notice}</p>}

      <textarea
        aria-label="Draft reply"
        className="h-44 w-full rounded-md border border-gray-300 bg-white p-2.5 text-xs leading-relaxed text-gray-800 outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      {draft.action_items.length > 0 && (
        <details open>
          <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Follow-up items ({draft.action_items.length})
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-gray-700">
            {draft.action_items.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onInsertDraft(text);
            setStatus("Inserted into reply composer below the email.");
          }}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#0f6cbd] px-3 py-2 text-xs font-medium text-white hover:bg-[#115ea3]"
        >
          <ReplyIcon size={14} />
          Insert into reply
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center justify-center gap-1 rounded-md border border-gray-300 px-2.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
          title="Copy draft"
        >
          <CopyIcon size={14} />
        </button>
      </div>

      <p className="text-[11px] text-gray-500">
        {status ?? "The app never sends email. Review and send manually in Outlook."}
      </p>
    </div>
  );
}
