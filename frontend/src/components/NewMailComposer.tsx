import { useState } from "react";
import { composeWithAi, saveNewDraft, sendNewMail } from "../services/api";
import {
  ChevronDownIcon,
  CopyIcon,
  SendIcon,
  SparkleIcon,
  TrashIcon,
} from "./Icons";

interface Props {
  graphConnected: boolean;
  aiModel: string | null;
  userName?: string | null;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  body: string;
  onChange: (patch: Partial<{ to: string; cc: string; bcc: string; subject: string; body: string }>) => void;
  onDiscard: () => void;
  onSent: (message: string) => void;
  onDraftSaved?: () => void;
}

function splitAddresses(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.includes("@"));
}

export function NewMailComposer({
  graphConnected,
  userName,
  to,
  cc,
  bcc,
  subject,
  body,
  onChange,
  onDiscard,
  onSent,
  onDraftSaved,
}: Props) {
  const [showBcc, setShowBcc] = useState(Boolean(bcc));
  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [aiBarOpen, setAiBarOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const toList = splitAddresses(to);
  const canSend = toList.length > 0 && !sending;

  const handleSend = async () => {
    if (toList.length === 0) {
      setError("Enter at least one valid email address in the To field.");
      return;
    }
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await sendNewMail({
        subject: subject.trim(),
        body,
        to_addresses: toList,
        cc_addresses: splitAddresses(cc),
        bcc_addresses: splitAddresses(bcc),
        draft_id: draftId,
      });
      setDraftId(null);
      onSent(res.message || "Email sent via Microsoft Graph.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setSending(false);
    }
  };

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setError(null);
    setNotice(null);
    try {
      const res = await saveNewDraft({
        subject: subject.trim(),
        body,
        to_addresses: splitAddresses(to),
        cc_addresses: splitAddresses(cc),
        bcc_addresses: splitAddresses(bcc),
        draft_id: draftId,
      });
      if (res.draft_id) setDraftId(res.draft_id);
      setNotice(res.message || "Saved to Drafts.");
      onDraftSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await composeWithAi({
        prompt: aiPrompt.trim(),
        to_addresses: toList,
        subject_hint: subject.trim() || undefined,
        user_name: userName || undefined,
      });
      if (res.compose) {
        onChange({
          subject: subject.trim() ? subject : res.compose.subject,
          body: res.compose.body,
        });
        setNotice(
          res.mode === "ai"
            ? "Drafted with AI. Review before clicking Send."
            : res.notice ?? "Template fallback inserted. Review before sending.",
        );
        setAiPrompt("");
        setAiBarOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate email draft.");
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-1 flex-col rounded-lg border border-[#e0e0e0] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
      {/* Top Compose Action Bar (matches New Outlook) */}
      <div className="flex items-center justify-between border-b border-[#f0f0f0] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="inline-flex overflow-hidden rounded border border-[#e0e0e0]">
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={!canSend}
              className={`inline-flex items-center gap-2 px-4 py-1.5 text-[13px] font-medium transition ${
                canSend
                  ? "bg-[#185abd] text-white hover:bg-[#144ea3]"
                  : "bg-[#f3f2f1] text-[#a19f9d]"
              }`}
            >
              <SendIcon size={14} />
              {sending ? "Sending…" : "Send"}
            </button>
            <button
              type="button"
              disabled={!canSend}
              className={`flex items-center border-l px-1.5 ${
                canSend
                  ? "border-white/25 bg-[#185abd] text-white hover:bg-[#144ea3]"
                  : "border-[#e0e0e0] bg-[#f3f2f1] text-[#a19f9d]"
              }`}
              title="Send options"
              aria-label="Send options"
            >
              <ChevronDownIcon size={12} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAiBarOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition ${
              aiBarOpen
                ? "border-[#185abd] bg-[#ebf3fc] text-[#185abd]"
                : "border-[#d6d6d6] bg-white text-[#242424] hover:bg-[#f0f6ff] hover:text-[#185abd]"
            }`}
          >
            <SparkleIcon size={13} className="text-[#185abd]" />
            Draft with AI
          </button>

          <button
            type="button"
            onClick={() => void handleSaveDraft()}
            disabled={savingDraft}
            className="inline-flex items-center gap-1 rounded border border-[#d6d6d6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#242424] hover:bg-[#f3f2f1] disabled:opacity-50"
          >
            {savingDraft ? "Saving…" : "Save draft"}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(`${subject ? `Subject: ${subject}\n\n` : ""}${body}`);
              setNotice("Copied email draft to clipboard.");
            }}
            className="flex h-8 w-8 items-center justify-center rounded text-[#424242] hover:bg-[#f3f2f1]"
            title="Copy draft"
          >
            <CopyIcon size={15} />
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="flex h-8 w-8 items-center justify-center rounded text-[#424242] hover:bg-[#fde7e9] hover:text-[#c50f1f]"
            title="Discard draft"
            aria-label="Discard draft"
          >
            <TrashIcon size={16} />
          </button>
        </div>
      </div>

      {/* Inline AI Compose Prompt Bar */}
      {aiBarOpen && (
        <form
          onSubmit={(e) => void handleAiGenerate(e)}
          className="flex items-center gap-2 border-b border-[#d0e2f7] bg-[#f4f8fe] px-4 py-2"
        >
          <SparkleIcon size={15} className="shrink-0 text-[#185abd]" />
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder={`Tell AI what to write (e.g., "Request leave tomorrow for a doctor visit")…`}
            className="flex-1 rounded border border-[#c7dcf5] bg-white px-2.5 py-1 text-xs outline-none focus:border-[#185abd]"
            autoFocus
          />
          <button
            type="submit"
            disabled={aiBusy || !aiPrompt.trim()}
            className="rounded bg-[#185abd] px-3 py-1 text-xs font-medium text-white hover:bg-[#144ea3] disabled:opacity-50"
          >
            {aiBusy ? "Writing…" : "Generate"}
          </button>
        </form>
      )}

      {/* Alerts */}
      {error && (
        <div className="mx-4 mt-2.5 rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mx-4 mt-2.5 rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs text-[#0f548c]">
          {notice}
        </div>
      )}
      {!graphConnected && (
        <div className="mx-4 mt-2.5 rounded border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          Sample mode: connect a Microsoft Graph access token with <strong>Mail.Send</strong> scope to send emails.
        </div>
      )}

      {/* Recipient & Subject Fields */}
      <div className="space-y-1.5 px-4 pt-3">
        <div className="flex items-center gap-3">
          <span className="w-12 shrink-0 rounded border border-[#d6d6d6] bg-white py-1 text-center text-xs font-medium text-[#424242]">
            To
          </span>
          <input
            type="text"
            value={to}
            onChange={(e) => onChange({ to: e.target.value })}
            placeholder="name@company.com (comma or semicolon separated)"
            className="flex-1 border-b border-[#e5e5e5] py-1.5 text-[13.5px] text-[#242424] outline-none focus:border-[#185abd]"
          />
          {!showBcc && (
            <button
              type="button"
              onClick={() => setShowBcc(true)}
              className="rounded px-2 py-1 text-xs font-medium text-[#616161] hover:bg-[#f3f2f1] hover:text-[#242424]"
            >
              Bcc
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="w-12 shrink-0 rounded border border-[#d6d6d6] bg-white py-1 text-center text-xs font-medium text-[#424242]">
            Cc
          </span>
          <input
            type="text"
            value={cc}
            onChange={(e) => onChange({ cc: e.target.value })}
            placeholder=""
            className="flex-1 border-b border-[#e5e5e5] py-1.5 text-[13.5px] text-[#242424] outline-none focus:border-[#185abd]"
          />
        </div>

        {showBcc && (
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0 rounded border border-[#d6d6d6] bg-white py-1 text-center text-xs font-medium text-[#424242]">
              Bcc
            </span>
            <input
              type="text"
              value={bcc}
              onChange={(e) => onChange({ bcc: e.target.value })}
              placeholder=""
              className="flex-1 border-b border-[#e5e5e5] py-1.5 text-[13.5px] text-[#242424] outline-none focus:border-[#185abd]"
            />
          </div>
        )}

        <div className="pt-1">
          <input
            type="text"
            value={subject}
            onChange={(e) => onChange({ subject: e.target.value })}
            placeholder="Add a subject"
            className="w-full border-b border-[#e5e5e5] py-2 text-[14.5px] text-[#242424] outline-none placeholder:text-[#707070] focus:border-[#185abd]"
          />
        </div>
      </div>

      {/* Spacious Email Body Editor */}
      <div className="flex flex-1 flex-col px-4 py-3">
        <textarea
          value={body}
          onChange={(e) => onChange({ body: e.target.value })}
          placeholder="Type your message here…"
          className="min-h-[280px] flex-1 resize-none border-0 bg-transparent text-[14px] leading-relaxed text-[#242424] outline-none"
        />
      </div>
    </div>
  );
}
