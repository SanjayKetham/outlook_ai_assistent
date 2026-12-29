import { useState } from "react";
import { clearGraphConfig, saveGraphConfig } from "../services/api";
import type { OutlookStatus } from "../types/mail";
import { CloseIcon, ShieldAlertIcon } from "./Icons";

interface Props {
  open: boolean;
  status: OutlookStatus | null;
  onClose: () => void;
  onUpdated: (status: OutlookStatus) => void;
}

export function GraphConfigModal({ open, status, onClose, onUpdated }: Props) {
  const [token, setToken] = useState("");
  const [messagesUrl, setMessagesUrl] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token.trim() && !messagesUrl.trim()) {
      setError("Paste a Microsoft Graph access token (and optional GET URL).");
      return;
    }
    setBusy(true);
    try {
      const next = await saveGraphConfig({
        access_token: token.trim() || undefined,
        messages_url: messagesUrl.trim() || undefined,
      });
      setToken("");
      onUpdated(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save Graph settings.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await clearGraphConfig();
      setToken("");
      setMessagesUrl("");
      onUpdated(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect Graph.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-lg border border-gray-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Connect Microsoft Graph</h2>
            <p className="text-xs text-gray-500">
              Use <code className="rounded bg-gray-100 px-1">Mail.Read</code> to load mail and <code className="rounded bg-gray-100 px-1">Mail.Send</code> to send replies
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label="Close settings"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                status?.graph_configured
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              Graph: {status?.graph_configured ? "Connected" : "Sample data mode"}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                status?.ai_configured
                  ? "bg-blue-50 text-blue-700"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              AI: {status?.ai_configured ? "Connected" : "Fallback mode"}
            </span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Microsoft Graph Access Token
            </label>
            <div className="flex gap-2">
              <input
                type={showToken ? "text" : "password"}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="eyJ0eXAiOiJKV1QiLCJhbGciOi... (Bearer prefix optional)"
                className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="rounded-md border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                {showToken ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">
              Graph GET URL <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <input
              type="url"
              value={messagesUrl}
              onChange={(e) => setMessagesUrl(e.target.value)}
              placeholder="https://graph.microsoft.com/v1.0/me/messages?$top=25"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
            />
            <p className="mt-1 text-[11px] text-gray-500">
              Leave blank to use default folder endpoints like{" "}
              <code className="rounded bg-gray-100 px-1 py-0.5">/me/mailFolders/inbox/messages</code>.
              Only <code className="rounded bg-gray-100 px-1 py-0.5">graph.microsoft.com</code> URLs are accepted.
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-md bg-blue-50/70 p-2.5 text-[11px] text-blue-900">
            <ShieldAlertIcon size={15} className="mt-0.5 shrink-0 text-[#0f6cbd]" />
            <span>
              Your token is stored in <strong>backend memory only</strong> for this running session — never saved in the browser, never logged, and emails are only sent when you explicitly click Send.
            </span>
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}

          <div className="flex items-center justify-between pt-1">
            {status?.graph_configured ? (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy}
                className="rounded-md px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                Disconnect Graph
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-gray-300 px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-[#0f6cbd] px-4 py-2 text-xs font-medium text-white hover:bg-[#115ea3] disabled:opacity-50"
              >
                {busy ? "Connecting…" : "Connect & Fetch Mail"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
