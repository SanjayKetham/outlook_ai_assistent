import type { SummaryResponse } from "../types/ai";

interface Props {
  summary: SummaryResponse | null;
  notice?: string | null;
  provider?: string | null;
  mode?: "ai" | "fallback" | null;
  loading: boolean;
  error: string | null;
}

export function SummaryView({ summary, notice, mode, loading, error }: Props) {
  if (loading) {
    return (
      <div className="space-y-2.5 p-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#0f6cbd]">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#0f6cbd] border-t-transparent" />
          Summarizing with AI…
        </div>
        <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-gray-100" />
        <div className="h-3 w-4/6 animate-pulse rounded bg-gray-100" />
      </div>
    );
  }
  if (error) {
    return <p className="m-3 rounded-md bg-red-50 p-2.5 text-xs text-red-700">{error}</p>;
  }
  if (!summary) {
    return (
      <p className="p-3 text-xs text-gray-500">
        Click <strong>Summarize this email</strong> to extract key points, action items, and deadlines.
      </p>
    );
  }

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

      <div className="rounded-md border border-gray-200 bg-gray-50/70 p-2.5 text-xs leading-relaxed text-gray-800">
        {summary.summary}
      </div>

      {summary.key_points.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Key points
          </h3>
          <ul className="list-disc space-y-1 pl-4 text-xs text-gray-800">
            {summary.key_points.map((point, index) => (
              <li key={`${point}-${index}`}>{point}</li>
            ))}
          </ul>
        </section>
      )}

      {summary.action_items.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Action items
          </h3>
          <ul className="list-disc space-y-1 pl-4 text-xs text-gray-800">
            {summary.action_items.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </section>
      )}

      {summary.deadlines.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Deadlines
          </h3>
          <ul className="list-disc space-y-1 pl-4 text-xs font-medium text-amber-900">
            {summary.deadlines.map((deadline, index) => (
              <li key={`${deadline}-${index}`}>{deadline}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
