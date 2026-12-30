import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiPane, type AiTab } from "./components/AiPane";
import { GraphConfigModal } from "./components/GraphConfigModal";
import { NewMailComposer } from "./components/NewMailComposer";
import {
  AppLauncherIcon,
  ArchiveIcon,
  BellIcon,
  BlockIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ClockIcon,
  CloudIcon,
  ComposeNewIcon,
  CopilotLogo,
  DiscoverGroupsIcon,
  DraftIcon,
  FilterIcon,
  FlagIcon,
  FolderIcon,
  ForwardIcon,
  GridIcon,
  HamburgerIcon,
  IgnoreIcon,
  InboxIcon,
  MailIcon,
  MailOpenIcon,
  MeetingIcon,
  MoreDotsIcon,
  MoveFolderIcon,
  NoteIcon,
  PaperclipIcon,
  PeopleIcon,
  PhishingIcon,
  PinIcon,
  PolicyIcon,
  PrintIcon,
  QuickStepIcon,
  RefreshIcon,
  ReplyAllIcon,
  ReplyIcon,
  RulesFolderIcon,
  SearchIcon,
  SendIcon,
  ShieldAlertIcon,
  SortIcon,
  SparkleIcon,
  SweepIcon,
  TagIcon,
  TaskIcon,
  TeamsShareIcon,
  TrashIcon,
  UndoIcon,
  VivaInsightsIcon,
  DownloadIcon,
  CopyIcon,
  CloseIcon,
} from "./components/Icons";
import {
  ApiError,
  draftReply,
  getFolderCounts,
  getMessages,
  getStatus,
  saveReplyDraft,
  sendReply,
  summarizeBatch,
  summarizeEmail,
} from "./services/api";
import type { DraftReplyResponse, SummaryResponse } from "./types/ai";
import type { GraphProfile, MailMessage, OutlookStatus } from "./types/mail";

interface FolderDef {
  id: string;
  label: string;
  icon: typeof InboxIcon;
}

const FAVORITE_FOLDERS: FolderDef[] = [
  { id: "inbox", label: "Inbox", icon: InboxIcon },
  { id: "sentitems", label: "Sent Items", icon: SendIcon },
  { id: "drafts", label: "Drafts", icon: DraftIcon },
];

const ACCOUNT_FOLDERS: FolderDef[] = [
  { id: "inbox", label: "Inbox", icon: InboxIcon },
  { id: "drafts", label: "Drafts", icon: DraftIcon },
  { id: "sentitems", label: "Sent Items", icon: SendIcon },
  { id: "deleteditems", label: "Deleted Items", icon: TrashIcon },
  { id: "junkemail", label: "Junk Email", icon: ShieldAlertIcon },
  { id: "notes", label: "Notes", icon: NoteIcon },
  { id: "archive", label: "Archive", icon: ArchiveIcon },
  { id: "history", label: "Conversation History", icon: FolderIcon },
];

const AVATAR_COLORS = [
  "bg-[#8e734a]",
  "bg-[#0f6cbd]",
  "bg-[#038387]",
  "bg-[#8764b8]",
  "bg-[#ca5010]",
  "bg-[#498205]",
];

function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initials(name: string): string {
  const parts = name
    .replace(",", " ")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatListTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  return date.toLocaleDateString([], { weekday: "short", month: "2-digit", day: "2-digit" });
}

function formatFullTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function wrapHtmlForIframe(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>body{font-family:"Segoe UI",system-ui,sans-serif;font-size:13.5px;line-height:1.5;color:#242424;margin:0;padding:0;word-break:break-word;}img{max-width:100%;height:auto;}a{color:#0f6cbd;}table{max-width:100%;border-collapse:collapse;}</style></head><body>${html}</body></html>`;
}

export default function App() {
  const [status, setStatus] = useState<OutlookStatus | null>(null);
  const [profile, setProfile] = useState<GraphProfile | null>(null);
  const [source, setSource] = useState<"graph" | "sample" | "error">("sample");
  const [mailError, setMailError] = useState<string | null>(null);

  const [folder, setFolder] = useState("inbox");
  const [activeSection, setActiveSection] = useState<"favorites" | "account">("favorites");
  const [focusedTab, setFocusedTab] = useState<"focused" | "other">("focused");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [favoritesOpen, setFavoritesOpen] = useState(true);
  const [accountOpen, setAccountOpen] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("outlook_sidebar_w"));
      return saved >= 160 && saved <= 360 ? saved : 208;
    } catch {
      return 208;
    }
  });
  const [listWidth, setListWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("outlook_list_w"));
      return saved >= 220 && saved <= 560 ? saved : 330;
    } catch {
      return 330;
    }
  });
  const [aiPaneWidth, setAiPaneWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("outlook_ai_w"));
      return saved >= 260 && saved <= 680 ? saved : 350;
    } catch {
      return 350;
    }
  });
  const [activeResize, setActiveResize] = useState<"sidebar" | "list" | "ai" | null>(null);
  const resizeStartRef = useRef<{ pane: "sidebar" | "list" | "ai"; startX: number; startW: number } | null>(null);

  const startResize = (pane: "sidebar" | "list" | "ai", e: React.MouseEvent) => {
    e.preventDefault();
    const startW = pane === "sidebar" ? sidebarWidth : pane === "list" ? listWidth : aiPaneWidth;
    resizeStartRef.current = { pane, startX: e.clientX, startW };
    setActiveResize(pane);
  };

  useEffect(() => {
    if (!activeResize) return;
    const onMove = (e: MouseEvent) => {
      const drag = resizeStartRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      if (drag.pane === "sidebar") {
        const next = Math.min(360, Math.max(160, drag.startW + dx));
        setSidebarWidth(next);
        try { localStorage.setItem("outlook_sidebar_w", String(next)); } catch { /* ignore */ }
      } else if (drag.pane === "list") {
        const next = Math.min(560, Math.max(220, drag.startW + dx));
        setListWidth(next);
        try { localStorage.setItem("outlook_list_w", String(next)); } catch { /* ignore */ }
      } else {
        // AI pane sits on the right: dragging its left handle left increases its width.
        const next = Math.min(680, Math.max(260, drag.startW - dx));
        setAiPaneWidth(next);
        try { localStorage.setItem("outlook_ai_w", String(next)); } catch { /* ignore */ }
      }
    };
    const onUp = () => {
      resizeStartRef.current = null;
      setActiveResize(null);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [activeResize]);
  const [ribbonCollapsed, setRibbonCollapsed] = useState(false);
  const [ribbonTab, setRibbonTab] = useState<"File" | "Home" | "View" | "Help">("Home");

  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [folderCounts, setFolderCounts] = useState<Record<string, number>>({});
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [loadingMessages, setLoadingMessages] = useState(true);
  const replyDraftIdsRef = useRef<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Local visual-only toggles for Outlook UX feel
  const [flaggedOverrides, setFlaggedOverrides] = useState<Record<string, boolean>>({});
  const [pinnedOverrides, setPinnedOverrides] = useState<Record<string, boolean>>({});
  const [readOverrides, setReadOverrides] = useState<Record<string, boolean>>({});

  // Inline Reply Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<"Reply" | "Reply all" | "Forward">("Reply");
  const [composerBody, setComposerBody] = useState("");
  const [composerTo, setComposerTo] = useState("");
  const [composerSending, setComposerSending] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerNotice, setComposerNotice] = useState<string | null>(null);
  const composerRef = useRef<HTMLElement | null>(null);

  // New Mail compose view state (replaces reading pane like New Outlook)
  const [newMailOpen, setNewMailOpen] = useState(false);
  const [newMailDraft, setNewMailDraft] = useState({
    to: "",
    cc: "",
    bcc: "",
    subject: "",
    body: "",
  });
  const [sentToast, setSentToast] = useState<string | null>(null);

  // Right AI Assistant pane state
  const [aiPaneOpen, setAiPaneOpen] = useState(false);
  const [aiTab, setAiTab] = useState<AiTab>("summarize");
  const [includeHistory, setIncludeHistory] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiUsedHistory, setAiUsedHistory] = useState<boolean | null>(null);
  const [aiMode, setAiMode] = useState<"ai" | "fallback" | null>(null);
  const [aiProvider, setAiProvider] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [draft, setDraft] = useState<DraftReplyResponse | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Instant per-email AI cache so revisiting a summarized/drafted mail skips re-running Ollama.
  const aiCacheRef = useRef<
    Record<
      string,
      {
        summary?: { data: SummaryResponse; mode: "ai" | "fallback"; provider: string; notice: string | null; usedHistory: boolean };
        reply?: { data: DraftReplyResponse; mode: "ai" | "fallback"; provider: string; notice: string | null; usedHistory: boolean };
      }
    >
  >({});

  const loadStatus = useCallback(async () => {
    try {
      const s = await getStatus();
      setStatus(s);
    } catch {
      setStatus(null);
    }
  }, []);

  const loadFolderCounts = useCallback(async () => {
    try {
      const res = await getFolderCounts();
      setFolderCounts(res.counts);
    } catch {
      // Non-fatal: sidebar still works without counts.
    }
  }, []);

  const loadMessages = useCallback(async (targetFolder: string, q: string) => {
    setLoadingMessages(true);
    setMailError(null);
    try {
      const res = await getMessages({ folder: targetFolder, top: 30, search: q });
      setSource(res.source);
      setProfile(res.profile);
      setMailError(res.error);
      setMessages(res.messages);
      setSelectedId((prev) =>
        prev && res.messages.some((m) => m.id === prev) ? prev : res.messages[0]?.id ?? null,
      );
      void loadFolderCounts();
    } catch (err) {
      setSource("error");
      setMessages([]);
      setMailError(err instanceof Error ? err.message : "Could not load emails.");
    } finally {
      setLoadingMessages(false);
    }
  }, [loadFolderCounts]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    void loadMessages(folder, searchQuery);
  }, [folder, searchQuery, loadMessages]);

  const effectiveMessages = useMemo(
    () =>
      messages.map((m) => ({
        ...m,
        is_flagged: flaggedOverrides[m.id] ?? m.is_flagged,
        is_pinned: pinnedOverrides[m.id] ?? m.is_pinned,
        is_read: readOverrides[m.id] ?? m.is_read,
      })),
    [messages, flaggedOverrides, pinnedOverrides, readOverrides],
  );

  const visibleMessages = useMemo(() => {
    if (folder !== "inbox") return effectiveMessages;
    const filtered = effectiveMessages.filter((m) =>
      focusedTab === "focused"
        ? m.inference_classification !== "other"
        : m.inference_classification === "other",
    );
    return filtered.length > 0 ? filtered : focusedTab === "focused" ? effectiveMessages : [];
  }, [effectiveMessages, folder, focusedTab]);

  const groupedMessages = useMemo(() => {
    // Group follow-up emails into Outlook-style conversation threads.
    type ThreadItem = {
      key: string;
      latest: MailMessage;
      messages: MailMessage[];
      hasUnread: boolean;
      isPinned: boolean;
    };

    const threadMap = new Map<string, MailMessage[]>();
    for (const m of visibleMessages) {
      const normalizedSubj = m.subject.replace(/^(re|fwd|fw)\s*:\s*/i, "").trim().toLowerCase();
      const key = m.conversation_id || normalizedSubj || m.id;
      const list = threadMap.get(key) ?? [];
      list.push(m);
      threadMap.set(key, list);
    }

    const threads: ThreadItem[] = [];
    for (const [key, list] of threadMap.entries()) {
      const sorted = [...list].sort(
        (a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime(),
      );
      threads.push({
        key,
        latest: sorted[0],
        messages: sorted,
        hasUnread: sorted.some((m) => !m.is_read),
        isPinned: sorted.some((m) => m.is_pinned),
      });
    }
    threads.sort(
      (a, b) =>
        new Date(b.latest.received_at).getTime() - new Date(a.latest.received_at).getTime(),
    );

    const groups: { label: string; items: ThreadItem[] }[] = [];
    const order = ["Pinned", "Today", "Last Week", "Older"];
    const buckets: Record<string, ThreadItem[]> = {};
    for (const thread of threads) {
      const label = thread.isPinned ? "Pinned" : thread.latest.group || "Older";
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(thread);
    }
    for (const label of order) {
      if (buckets[label]?.length) groups.push({ label, items: buckets[label] });
    }
    for (const [label, items] of Object.entries(buckets)) {
      if (!order.includes(label) && items.length) groups.push({ label, items });
    }
    return groups;
  }, [visibleMessages]);

  const selectedEmail = useMemo(
    () => effectiveMessages.find((m) => m.id === selectedId) ?? null,
    [effectiveMessages, selectedId],
  );

  const selectedThreadEmails = useMemo(() => {
    if (!selectedEmail) return [];
    const norm = selectedEmail.subject.replace(/^(re|fwd|fw)\s*:\s*/i, "").trim().toLowerCase();
    const key = selectedEmail.conversation_id || norm || selectedEmail.id;
    return effectiveMessages
      .filter((m) => {
        const mNorm = m.subject.replace(/^(re|fwd|fw)\s*:\s*/i, "").trim().toLowerCase();
        return (m.conversation_id || mNorm || m.id) === key;
      })
      .sort((a, b) => new Date(a.received_at).getTime() - new Date(b.received_at).getTime());
  }, [effectiveMessages, selectedEmail]);

  const handleSummarizeThread = useCallback(async () => {
    if (selectedThreadEmails.length < 2) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setAiPaneOpen(true);
    setAiTab("summarize");
    setAiLoading(true);
    setAiError(null);
    setAiNotice(null);
    setSummary(null);

    try {
      const payload = selectedThreadEmails.map((m) => ({
        subject: m.subject,
        sender: { name: m.from_name, address: m.from_address },
        body_text: m.body_text || m.body_preview,
        conversation_id: m.conversation_id,
        message_id: m.id,
      }));
      const res = await summarizeBatch(payload, { chunk_size: 5 }, controller.signal);
      if (controller.signal.aborted) return;
      setAiMode(res.mode);
      setAiProvider(res.provider);
      setSummary(res.summary);
      setAiNotice(
        res.notice ??
          `Summarized ${res.total_emails} emails in ${res.chunks_processed} chunk${res.chunks_processed === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      setAiError(err instanceof ApiError ? err.message : "Could not summarize thread.");
    } finally {
      if (!controller.signal.aborted) setAiLoading(false);
    }
  }, [selectedThreadEmails]);

  const selectMessage = (msg: MailMessage) => {
    setNewMailOpen(false);
    setRibbonTab("Home");
    if (msg.id === selectedId) return;
    abortRef.current?.abort();
    setSelectedId(msg.id);
    const cacheKey = `${msg.id}:${includeHistory && status?.graph_configured ? "h1" : "h0"}`;
    const cached = aiCacheRef.current[cacheKey];
    setSummary(cached?.summary?.data ?? null);
    setDraft(cached?.reply?.data ?? null);
    setAiError(null);
    setAiNotice(cached?.summary?.notice ?? cached?.reply?.notice ?? null);
    setAiUsedHistory(cached?.summary?.usedHistory ?? cached?.reply?.usedHistory ?? null);
    setAiMode(cached?.summary?.mode ?? cached?.reply?.mode ?? null);
    setAiProvider(cached?.summary?.provider ?? cached?.reply?.provider ?? null);
    setComposerOpen(false);
    setComposerError(null);
    setComposerNotice(null);
    setComposerTo("");
  };

  const openNewMail = () => {
    setNewMailOpen(true);
    setRibbonTab("Home");
    setSentToast(null);
  };

  const handleDiscardNewMail = () => {
    setNewMailOpen(false);
    setNewMailDraft({ to: "", cc: "", bcc: "", subject: "", body: "" });
  };

  const handleNewMailSent = (msg: string) => {
    setNewMailOpen(false);
    setNewMailDraft({ to: "", cc: "", bcc: "", subject: "", body: "" });
    setSentToast(msg);
    setTimeout(() => setSentToast(null), 5000);
  };

  const runAi = useCallback(
    async (tab: AiTab, forceRefresh = false) => {
      if (!selectedEmail) return;
      const cacheKey = `${selectedEmail.id}:${includeHistory && status?.graph_configured ? "h1" : "h0"}`;
      const cachedEntry = aiCacheRef.current[cacheKey];
      if (!forceRefresh) {
        if (tab === "summarize" && cachedEntry?.summary) {
          setAiPaneOpen(true);
          setAiTab(tab);
          setSummary(cachedEntry.summary.data);
          setAiMode(cachedEntry.summary.mode);
          setAiProvider(cachedEntry.summary.provider);
          setAiNotice(cachedEntry.summary.notice);
          setAiUsedHistory(cachedEntry.summary.usedHistory);
          setAiError(null);
          return;
        }
        if (tab === "reply" && cachedEntry?.reply) {
          setAiPaneOpen(true);
          setAiTab(tab);
          setDraft(cachedEntry.reply.data);
          setAiMode(cachedEntry.reply.mode);
          setAiProvider(cachedEntry.reply.provider);
          setAiNotice(cachedEntry.reply.notice);
          setAiUsedHistory(cachedEntry.reply.usedHistory);
          setAiError(null);
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setAiPaneOpen(true);
      setAiTab(tab);
      setAiLoading(true);
      setAiError(null);
      setAiNotice(null);
      setAiUsedHistory(null);
      if (tab === "summarize") setSummary(null);
      else setDraft(null);

      const context = {
        subject: selectedEmail.subject,
        sender: { name: selectedEmail.from_name, address: selectedEmail.from_address },
        body_text: selectedEmail.body_text || selectedEmail.body_preview,
        conversation_id: selectedEmail.conversation_id,
        message_id: selectedEmail.id,
      };

      try {
        const useHistory = includeHistory && Boolean(status?.graph_configured);
        const result =
          tab === "summarize"
            ? await summarizeEmail(context, useHistory, controller.signal)
            : await draftReply(context, useHistory, controller.signal, profile?.display_name);

        if (controller.signal.aborted) return;
        setAiMode(result.mode);
        setAiProvider(result.provider);
        setAiNotice(result.notice ?? null);
        setAiUsedHistory(result.used_history);
        const cacheKey = `${selectedEmail.id}:${useHistory ? "h1" : "h0"}`;
        if (!aiCacheRef.current[cacheKey]) aiCacheRef.current[cacheKey] = {};
        if (tab === "summarize" && result.summary) {
          setSummary(result.summary);
          aiCacheRef.current[cacheKey].summary = {
            data: result.summary,
            mode: result.mode,
            provider: result.provider,
            notice: result.notice ?? null,
            usedHistory: result.used_history,
          };
        } else if (result.draft) {
          setDraft(result.draft);
          aiCacheRef.current[cacheKey].reply = {
            data: result.draft,
            mode: result.mode,
            provider: result.provider,
            notice: result.notice ?? null,
            usedHistory: result.used_history,
          };
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setAiError(err instanceof ApiError ? err.message : "Could not reach the AI backend.");
      } finally {
        if (!controller.signal.aborted) setAiLoading(false);
      }
    },
    [selectedEmail, includeHistory, status?.graph_configured, profile?.display_name],
  );

  const openComposer = (mode: "Reply" | "Reply all" | "Forward", initialBody = "") => {
    setComposerMode(mode);
    setComposerBody(initialBody);
    setComposerError(null);
    setComposerNotice(null);
    setComposerOpen(true);
    setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 60);
  };

  const handleInsertDraft = (body: string) => {
    openComposer("Reply", body);
    if (!selectedEmail) return;
    setComposerNotice("Saving draft to Outlook Drafts…");
    void saveReplyDraft({
      message_id: selectedEmail.id,
      body,
      subject: selectedEmail.subject,
      to_address: selectedEmail.from_address,
      to_name: selectedEmail.from_name,
      mode: "reply",
      draft_id: replyDraftIdsRef.current[selectedEmail.id] ?? null,
    })
      .then((res) => {
        if (res.draft_id) replyDraftIdsRef.current[selectedEmail.id] = res.draft_id;
        setComposerNotice(res.message || "Saved to Drafts.");
        void loadFolderCounts();
        if (folder === "drafts") void loadMessages("drafts", searchQuery);
      })
      .catch((err: unknown) => {
        setComposerNotice(null);
        setComposerError(
          err instanceof Error
            ? `Inserted into reply, but not saved to Outlook Drafts: ${err.message}`
            : "Inserted into reply, but could not save to Outlook Drafts.",
        );
      });
  };

  const handleSendReply = async () => {
    if (!selectedEmail) return;
    const trimmed = composerBody.trim();
    if (!trimmed) {
      setComposerError("Type a message before sending.");
      return;
    }
    const modeMap = {
      Reply: "reply",
      "Reply all": "reply_all",
      Forward: "forward",
    } as const;
    const toAddresses = composerTo
      .split(/[,;]/)
      .map((a) => a.trim())
      .filter(Boolean);
    if (composerMode === "Forward" && toAddresses.length === 0) {
      setComposerError("Enter at least one recipient email address to forward.");
      return;
    }

    setComposerSending(true);
    setComposerError(null);
    setComposerNotice(null);
    try {
      const res = await sendReply({
        message_id: selectedEmail.id,
        body: trimmed,
        mode: modeMap[composerMode],
        to_addresses: toAddresses,
        draft_id: replyDraftIdsRef.current[selectedEmail.id] ?? null,
      });
      delete replyDraftIdsRef.current[selectedEmail.id];
      setComposerNotice(res.message || "Reply sent via Microsoft Graph.");
      setComposerBody("");
      setComposerTo("");
      void loadFolderCounts();
      if (folder === "drafts" || folder === "inbox") void loadMessages(folder, searchQuery);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : "Could not send reply.");
    } finally {
      setComposerSending(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput);
  };

  const handleConfigUpdated = (next: OutlookStatus) => {
    setStatus(next);
    void loadMessages(folder, searchQuery);
  };

  const accountEmail = profile?.email || "demo.user@contoso.com";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#f5f5f5] text-[#242424]">
      {/* 1. Top Outlook Blue Header Bar */}
      <header className="flex h-12 shrink-0 items-center bg-[#185abd] px-2 text-white">
        <div className="flex items-center gap-2.5 pr-4">
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded hover:bg-white/15"
            title="App launcher"
          >
            <AppLauncherIcon size={18} />
          </button>
          <span className="text-[15.5px] font-semibold tracking-tight">Outlook</span>
        </div>

        <form onSubmit={handleSearchSubmit} className="ml-8 flex w-full max-w-[440px] items-center">
          <div className="flex h-8 w-full items-center gap-2 rounded bg-white/95 px-2.5 text-[#242424] shadow-xs focus-within:bg-white focus-within:ring-2 focus-within:ring-white/40">
            <SearchIcon size={15} className="shrink-0 text-[#424242]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#616161]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearchQuery("");
                }}
                className="text-gray-400 hover:text-gray-700"
                aria-label="Clear search"
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        </form>

        <div className="ml-auto flex items-center gap-1 pr-1">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="mr-1 hidden items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium hover:bg-white/15 sm:flex"
            title="Connect Microsoft Graph token & URL"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                source === "graph"
                  ? "bg-emerald-300"
                  : source === "error"
                    ? "bg-rose-300"
                    : "bg-amber-300"
              }`}
            />
            <span>{source === "graph" ? "Connected" : "Connect Graph"}</span>
          </button>
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded hover:bg-white/15"
            title="Notifications"
          >
            <BellIcon size={17} />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-9 w-9 items-center justify-center rounded hover:bg-white/15"
            title="Graph Token & Settings"
          >
            <MoreDotsIcon size={18} />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-[#0f4c81] text-[12px] font-semibold tracking-wide text-white hover:bg-[#0c3f6c]"
            title={accountEmail}
            aria-label="Account KS"
          >
            KS
          </button>
        </div>
      </header>

      {/* Main Body below blue bar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* 2. Far-left Narrow Navigation Rail */}
        <nav className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-[#e5e5e5] bg-[#f0f0f0] py-2">
          <button
            type="button"
            className="relative flex h-10 w-10 items-center justify-center rounded-md bg-white text-[#0f6cbd] shadow-xs"
            title="Mail"
          >
            <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#0f6cbd]" />
            <MailIcon size={19} />
          </button>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#424242] hover:bg-white/70"
            title="Calendar"
          >
            <CalendarIcon size={18} />
          </button>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#424242] hover:bg-white/70"
            title="People"
          >
            <PeopleIcon size={18} />
          </button>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#424242] hover:bg-white/70"
            title="To Do"
          >
            <TaskIcon size={18} />
          </button>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#424242] hover:bg-white/70"
            title="OneDrive"
          >
            <CloudIcon size={18} />
          </button>
          <button
            type="button"
            onClick={() => setAiPaneOpen((v) => !v)}
            className={`mt-auto flex h-10 w-10 items-center justify-center rounded-md hover:bg-white/70 ${
              aiPaneOpen ? "bg-white shadow-xs" : ""
            }`}
            title="AI Assistant"
          >
            <CopilotLogo size={20} />
          </button>
        </nav>

        {/* Right of nav rail: Ribbon + 3/4 Panes */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* 3. Ribbon Tabs + Action Toolbar */}
          <div className="shrink-0 bg-[#f5f5f5] px-2 pt-1 pb-2">
            <div className="flex items-center gap-4 px-1.5 pb-1 text-[13px] text-[#424242]">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="flex h-7 w-7 items-center justify-center rounded text-[#424242] hover:bg-[#e8e8e8]"
                title="Toggle folder pane"
              >
                <HamburgerIcon size={16} />
              </button>
              {(["File", "Home", "View", "Help"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRibbonTab(tab)}
                  className={`relative pb-1 font-medium transition ${
                    ribbonTab === tab && !newMailOpen ? "font-semibold text-[#242424]" : "hover:text-[#242424]"
                  }`}
                >
                  {tab}
                  {ribbonTab === tab && !newMailOpen && (
                    <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-[#185abd]" />
                  )}
                </button>
              ))}
              {newMailOpen && (
                <>
                  <span className="relative pb-1 font-semibold text-[#242424]">
                    Message
                    <span className="absolute right-0 bottom-0 left-0 h-[2.5px] rounded-full bg-[#185abd]" />
                  </span>
                  <span className="hidden pb-1 text-[#616161] lg:inline">Insert</span>
                  <span className="hidden pb-1 text-[#616161] lg:inline">Format text</span>
                  <span className="hidden pb-1 text-[#616161] xl:inline">Draw</span>
                  <span className="hidden pb-1 text-[#616161] xl:inline">Options</span>
                </>
              )}
            </div>

            {!ribbonCollapsed && (
              <div className="flex items-stretch gap-2">
                <div className="flex flex-1 items-stretch overflow-x-auto rounded-lg border border-[#e0e0e0] bg-white px-1.5 pt-1.5 pb-1 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {/* Group: New */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={openNewMail}
                      className="flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[11px] text-[#242424] hover:bg-[#f3f2f1]"
                    >
                      <ComposeNewIcon size={22} className="text-[#424242]" />
                      <span className="leading-tight">New</span>
                      <ChevronDownIcon size={10} className="text-[#616161]" />
                    </button>
                    <span className="mt-0.5 text-[10px] text-[#707070]">New</span>
                  </div>
                  <div className="mx-1 my-1 w-px shrink-0 bg-[#e5e5e5]" />

                  {/* Group: Delete */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-0.5">
                    <div className="flex items-start gap-0.5">
                      <div className="flex flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                        >
                          <IgnoreIcon size={14} className="text-[#c4314b]" />
                          <span>Ignore</span>
                        </button>
                        <button
                          type="button"
                          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                        >
                          <BlockIcon size={14} className="text-[#c4314b]" />
                          <span>Block</span>
                          <ChevronDownIcon size={9} className="text-[#616161]" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("account");
                          setFolder("deleteditems");
                        }}
                        className="flex flex-col items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <TrashIcon size={21} className="text-[#424242]" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("account");
                          setFolder("archive");
                        }}
                        className="flex flex-col items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <ArchiveIcon size={21} className="text-[#107c10]" />
                        <span>Archive</span>
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Delete</span>
                  </div>
                  <div className="mx-1 my-1 w-px shrink-0 bg-[#e5e5e5]" />

                  {/* Group: Respond */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-0.5">
                    <div className="flex items-start gap-0.5">
                      <button
                        type="button"
                        disabled={!selectedEmail}
                        onClick={() => openComposer("Reply")}
                        className="flex flex-col items-center gap-1 rounded px-2 py-1 text-[11px] text-[#242424] hover:bg-[#f3f2f1] disabled:opacity-40"
                      >
                        <ReplyIcon size={21} className="text-[#744da9]" />
                        <span>Reply</span>
                      </button>
                      <button
                        type="button"
                        disabled={!selectedEmail}
                        onClick={() => openComposer("Reply all")}
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#242424] hover:bg-[#f3f2f1] disabled:opacity-40"
                      >
                        <ReplyAllIcon size={21} className="text-[#744da9]" />
                        <span className="text-center leading-tight">Reply<br />all</span>
                      </button>
                      <button
                        type="button"
                        disabled={!selectedEmail}
                        onClick={() => openComposer("Forward")}
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#242424] hover:bg-[#f3f2f1] disabled:opacity-40"
                      >
                        <ForwardIcon size={21} className="text-[#0f6cbd]" />
                        <span>Forward</span>
                        <ChevronDownIcon size={9} className="text-[#616161]" />
                      </button>
                      <button
                        type="button"
                        className="flex flex-col items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <MeetingIcon size={21} className="text-[#744da9]" />
                        <span>Meeting</span>
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Respond</span>
                  </div>
                  <div className="mx-1 my-1 w-px shrink-0 bg-[#e5e5e5]" />

                  {/* Group: Teams */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-0.5">
                    <button
                      type="button"
                      className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                    >
                      <TeamsShareIcon size={21} className="text-[#616161]" />
                      <span className="text-center leading-tight">Share to<br />Teams</span>
                    </button>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Teams</span>
                  </div>
                  <div className="mx-1 my-1 w-px shrink-0 bg-[#e5e5e5]" />

                  {/* Group: Move */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-0.5">
                    <div className="flex items-start gap-0.5">
                      <button
                        type="button"
                        className="flex flex-col items-center gap-1 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <SweepIcon size={20} className="text-[#424242]" />
                        <span>Sweep</span>
                      </button>
                      <button
                        type="button"
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <MoveFolderIcon size={21} className="text-[#0f6cbd]" />
                        <span>Move</span>
                        <ChevronDownIcon size={9} className="text-[#616161]" />
                      </button>
                      <button
                        type="button"
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <RulesFolderIcon size={21} className="text-[#616161]" />
                        <span>Rules</span>
                        <ChevronDownIcon size={9} className="text-[#616161]" />
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Move</span>
                  </div>
                  <div className="mx-1 my-1 w-px shrink-0 bg-[#e5e5e5]" />

                  {/* Group: Quick steps */}
                  <div className="hidden shrink-0 flex-col items-center justify-between px-1 2xl:flex">
                    <div className="flex h-[54px] items-stretch overflow-hidden rounded border border-[#e0e0e0] bg-[#fafafa]">
                      <button
                        type="button"
                        className="flex items-start gap-1.5 px-2.5 py-1.5 text-[11px] text-[#424242] hover:bg-[#f0f0f0]"
                      >
                        <QuickStepIcon size={14} />
                        <span>Quick steps</span>
                      </button>
                      <button
                        type="button"
                        className="flex items-center border-l border-[#e0e0e0] px-1 text-[#616161] hover:bg-[#f0f0f0]"
                        aria-label="More quick steps"
                      >
                        <ChevronDownIcon size={11} />
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Quick steps</span>
                  </div>
                  <div className="mx-1 my-1 hidden w-px shrink-0 bg-[#e5e5e5] 2xl:block" />

                  {/* Group: Tags */}
                  <div className="flex shrink-0 flex-col items-center justify-between px-0.5">
                    <div className="flex items-start gap-0.5">
                      <button
                        type="button"
                        disabled={!selectedEmail}
                        onClick={() => {
                          if (!selectedEmail) return;
                          setReadOverrides((p) => ({
                            ...p,
                            [selectedEmail.id]: !selectedEmail.is_read,
                          }));
                        }}
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1] disabled:opacity-40"
                      >
                        <MailOpenIcon size={20} className="text-[#424242]" />
                        <span className="text-center leading-tight">Read /<br />Unread</span>
                      </button>
                      <div className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          className="flex items-center gap-1 rounded px-1.5 py-[2px] text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                        >
                          <TagIcon size={12} className="text-[#616161]" />
                          <span>Categorize</span>
                          <ChevronDownIcon size={9} className="text-[#616161]" />
                        </button>
                        <button
                          type="button"
                          disabled={!selectedEmail}
                          onClick={() => {
                            if (!selectedEmail) return;
                            setFlaggedOverrides((p) => ({
                              ...p,
                              [selectedEmail.id]: !selectedEmail.is_flagged,
                            }));
                          }}
                          className="flex items-center gap-1 rounded px-1.5 py-[2px] text-[11px] text-[#424242] hover:bg-[#f3f2f1] disabled:opacity-40"
                        >
                          <FlagIcon size={12} className="text-[#c50f1f]" />
                          <span>Flag</span>
                          <ChevronDownIcon size={9} className="text-[#616161]" />
                        </button>
                        <button
                          type="button"
                          disabled={!selectedEmail}
                          onClick={() => {
                            if (!selectedEmail) return;
                            setPinnedOverrides((p) => ({
                              ...p,
                              [selectedEmail.id]: !selectedEmail.is_pinned,
                            }));
                          }}
                          className="flex items-center gap-1 rounded px-1.5 py-[2px] text-[11px] text-[#424242] hover:bg-[#f3f2f1] disabled:opacity-40"
                        >
                          <PinIcon size={12} className="text-[#0f6cbd]" />
                          <span>Pin</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="hidden flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1] xl:flex"
                      >
                        <ClockIcon size={20} className="text-[#424242]" />
                        <span>Snooze</span>
                        <ChevronDownIcon size={9} className="text-[#616161]" />
                      </button>
                      <button
                        type="button"
                        className="hidden flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1] xl:flex"
                      >
                        <PolicyIcon size={20} />
                        <span>Policy</span>
                        <ChevronDownIcon size={9} className="text-[#616161]" />
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Tags</span>
                  </div>
                  <div className="mx-1 my-1 hidden w-px shrink-0 bg-[#e5e5e5] lg:block" />

                  {/* Group: Print */}
                  <div className="hidden shrink-0 flex-col items-center justify-between px-0.5 lg:flex">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex flex-col items-center gap-1 rounded px-2 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                    >
                      <PrintIcon size={21} className="text-[#424242]" />
                      <span>Print</span>
                    </button>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Print</span>
                  </div>
                  <div className="mx-1 my-1 hidden w-px shrink-0 bg-[#e5e5e5] xl:block" />

                  {/* Group: Add-ins */}
                  <div className="hidden shrink-0 flex-col items-center justify-between px-0.5 xl:flex">
                    <div className="flex items-start gap-0.5">
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                        title="Graph Token & Settings"
                      >
                        <GridIcon size={20} className="text-[#424242]" />
                        <span className="text-center leading-tight">More<br />apps</span>
                      </button>
                      <button
                        type="button"
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <PhishingIcon size={20} className="text-[#424242]" />
                        <span className="text-center leading-tight">Report as<br />Phishing</span>
                      </button>
                      <button
                        type="button"
                        className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                      >
                        <VivaInsightsIcon size={21} />
                        <span className="text-center leading-tight">Viva<br />Insights</span>
                      </button>
                    </div>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Add-ins</span>
                  </div>
                  <div className="mx-1 my-1 hidden w-px shrink-0 bg-[#e5e5e5] 2xl:block" />

                  {/* Group: Find */}
                  <div className="hidden shrink-0 flex-col items-center justify-between px-0.5 2xl:flex">
                    <button
                      type="button"
                      className="flex flex-col items-center gap-0.5 rounded px-1.5 py-1 text-[11px] text-[#424242] hover:bg-[#f3f2f1]"
                    >
                      <DiscoverGroupsIcon size={21} className="text-[#424242]" />
                      <span className="text-center leading-tight">Discover<br />groups</span>
                    </button>
                    <span className="mt-0.5 text-[10px] text-[#707070]">Find</span>
                  </div>
                  <div className="mx-1 my-1 hidden w-px shrink-0 bg-[#e5e5e5] 2xl:block" />

                  {/* Group: Undo */}
                  <div className="hidden shrink-0 flex-col items-center justify-between px-0.5 2xl:flex">
                    <button
                      type="button"
                      disabled
                      className="flex flex-col items-center gap-1 rounded px-2 py-1 text-[11px] text-[#a19f9d]"
                    >
                      <UndoIcon size={20} />
                      <span>Undo</span>
                    </button>
                    <span className="mt-0.5 text-[10px] text-[#a19f9d]">Undo</span>
                  </div>

                  {/* Collapse Ribbon Chevron */}
                  <button
                    type="button"
                    onClick={() => setRibbonCollapsed(true)}
                    className="ml-auto self-end rounded p-1 text-[#616161] hover:bg-[#f3f2f1]"
                    title="Collapse ribbon"
                  >
                    <ChevronUpIcon size={12} />
                  </button>
                </div>

                {/* Separate Right Copilot Card Button */}
                <button
                  type="button"
                  onClick={() => setAiPaneOpen((v) => !v)}
                  className={`flex w-[76px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11.5px] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition ${
                    aiPaneOpen
                      ? "border-[#185abd] bg-[#ebf3fc] text-[#185abd]"
                      : "border-[#e0e0e0] bg-white text-[#242424] hover:bg-[#f3f2f1]"
                  }`}
                >
                  <CopilotLogo size={26} />
                  <span>Copilot</span>
                </button>
              </div>
            )}

            {ribbonCollapsed && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setRibbonCollapsed(false)}
                  className="inline-flex items-center gap-1 rounded border border-[#e0e0e0] bg-white px-2 py-0.5 text-[11px] text-[#616161] hover:bg-[#f3f2f1]"
                >
                  <ChevronDownIcon size={12} /> Show ribbon
                </button>
              </div>
            )}
          </div>

          {/* 4. Multi-pane Workspace */}
          <div
            className={`flex min-h-0 flex-1 overflow-hidden border-t border-[#e5e5e5] bg-white ${
              activeResize ? "select-none cursor-col-resize" : ""
            }`}
          >
            {/* Pane 1: Folder Sidebar */}
            {sidebarOpen && (
            <>
            <aside
              style={{ width: sidebarWidth }}
              className="hidden shrink-0 flex-col overflow-y-auto bg-[#f5f5f5] px-2 py-2 md:flex"
            >
              <button
                type="button"
                onClick={() => setFavoritesOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-semibold text-[#424242] hover:bg-[#eaeaea]"
              >
                {favoritesOpen ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                Favorites
              </button>
              {favoritesOpen && (
                <div className="mb-3 space-y-0.5 pl-2">
                  {FAVORITE_FOLDERS.map((f) => {
                    const Icon = f.icon;
                    const active = activeSection === "favorites" && folder === f.id;
                    return (
                      <button
                        key={`fav-${f.id}`}
                        type="button"
                        onClick={() => {
                          setActiveSection("favorites");
                          setFolder(f.id);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition ${
                          active
                            ? "bg-[#e1e9f4] font-semibold text-[#0f548c]"
                            : "text-[#424242] hover:bg-[#eaeaea]"
                        }`}
                      >
                        <Icon size={16} />
                        <span className="flex-1 truncate text-left">{f.label}</span>
                        {Boolean(folderCounts[f.id]) && (
                          <span
                            className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              f.id === "drafts"
                                ? "text-[#0f548c]"
                                : "text-[#0f6cbd]"
                            }`}
                          >
                            {folderCounts[f.id]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => setAccountOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-semibold text-[#424242] hover:bg-[#eaeaea]"
              >
                {accountOpen ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
                <span className="truncate">{accountEmail}</span>
              </button>
              {accountOpen && (
                <div className="space-y-0.5 pl-2">
                  {ACCOUNT_FOLDERS.map((f) => {
                    const Icon = f.icon;
                    const active = activeSection === "account" && folder === f.id;
                    return (
                      <button
                        key={`acc-${f.id}`}
                        type="button"
                        onClick={() => {
                          setActiveSection("account");
                          setFolder(f.id);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] transition ${
                          active
                            ? "bg-[#e1e9f4] font-semibold text-[#0f548c]"
                            : "text-[#424242] hover:bg-[#eaeaea]"
                        }`}
                      >
                        <Icon size={16} />
                        <span className="flex-1 truncate text-left">{f.label}</span>
                        {Boolean(folderCounts[f.id]) && (
                          <span
                            className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              f.id === "drafts"
                                ? "text-[#0f548c]"
                                : "text-[#0f6cbd]"
                            }`}
                          >
                            {folderCounts[f.id]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize folder pane"
              onMouseDown={(e) => startResize("sidebar", e)}
              title="Drag to resize folders"
              className={`hidden w-[5px] shrink-0 cursor-col-resize border-r border-[#e5e5e5] bg-[#f5f5f5] transition-colors hover:bg-[#0f6cbd]/40 md:block ${
                activeResize === "sidebar" ? "bg-[#0f6cbd]/60" : ""
              }`}
            />
            </>
            )}

            {/* Pane 2: Message List */}
            <section
              style={{ width: listWidth }}
              className="flex shrink-0 flex-col bg-white"
            >
              <div className="flex items-center justify-between border-b border-[#e5e5e5] px-3 py-2">
                <div className="flex items-center gap-4 text-[13px]">
                  <button
                    type="button"
                    onClick={() => setFocusedTab("focused")}
                    className={`relative pb-1 font-semibold ${
                      focusedTab === "focused" ? "text-[#0f6cbd]" : "text-[#616161] hover:text-[#242424]"
                    }`}
                  >
                    Focused
                    {focusedTab === "focused" && (
                      <span className="absolute right-0 -bottom-2 left-0 h-[2px] bg-[#0f6cbd]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusedTab("other")}
                    className={`relative pb-1 font-semibold ${
                      focusedTab === "other" ? "text-[#0f6cbd]" : "text-[#616161] hover:text-[#242424]"
                    }`}
                  >
                    Other
                    {focusedTab === "other" && (
                      <span className="absolute right-0 -bottom-2 left-0 h-[2px] bg-[#0f6cbd]" />
                    )}
                  </button>
                </div>
                <div className="flex items-center gap-1 text-[#616161]">
                  <button
                    type="button"
                    onClick={() => void loadMessages(folder, searchQuery)}
                    className="rounded p-1 hover:bg-[#f3f2f1]"
                    title="Refresh"
                  >
                    <RefreshIcon size={14} />
                  </button>
                  <button type="button" className="rounded p-1 hover:bg-[#f3f2f1]" title="Filter">
                    <FilterIcon size={14} />
                  </button>
                  <button type="button" className="rounded p-1 hover:bg-[#f3f2f1]" title="Sort">
                    <SortIcon size={14} />
                  </button>
                </div>
              </div>

              {source === "sample" && (
                <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
                  <span>Showing sample emails</span>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="font-semibold text-[#0f6cbd] hover:underline"
                  >
                    Connect Graph
                  </button>
                </div>
              )}

              {source === "error" && mailError && (
                <div className="border-b border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                  <p>{mailError}</p>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="mt-1 font-semibold text-[#0f6cbd] hover:underline"
                  >
                    Update Graph token / URL
                  </button>
                </div>
              )}

              <div className="flex-1 overflow-y-auto">
                {loadingMessages ? (
                  <div className="space-y-3 p-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="space-y-1.5 rounded-md border border-gray-100 p-2.5">
                        <div className="h-3 w-2/3 animate-pulse rounded bg-gray-100" />
                        <div className="h-3 w-5/6 animate-pulse rounded bg-gray-100" />
                        <div className="h-2.5 w-full animate-pulse rounded bg-gray-100" />
                      </div>
                    ))}
                  </div>
                ) : groupedMessages.length === 0 ? (
                  <div className="p-6 text-center text-xs text-gray-500">
                    No messages in this view.
                  </div>
                ) : (
                  groupedMessages.map((group) => (
                    <div key={group.label}>
                      <div className="flex items-center gap-1.5 border-b border-[#f0f0f0] bg-[#fafafa] px-3 py-1.5 text-xs font-semibold text-[#424242]">
                        <ChevronDownIcon size={13} className="text-gray-500" />
                        {group.label}
                      </div>
                      {group.items.map((thread) => {
                        const msg = thread.latest;
                        const isMulti = thread.messages.length > 1;
                        const isExpanded = Boolean(expandedThreads[thread.key]);
                        const threadSelected = thread.messages.some((m) => m.id === selectedId);
                        const selected = msg.id === selectedId;
                        const toggleExpand = (e: React.MouseEvent) => {
                          e.stopPropagation();
                          setExpandedThreads((prev) => ({
                            ...prev,
                            [thread.key]: !prev[thread.key],
                          }));
                        };

                        if (isMulti && isExpanded) {
                          return (
                            <div
                              key={thread.key}
                              className="border-b border-[#e5e5e5] bg-[#f8f9fa]"
                            >
                              {/* Expanded Conversation Header */}
                              <div
                                onClick={toggleExpand}
                                className="flex cursor-pointer items-start gap-1.5 px-2 py-2 hover:bg-[#f0f2f5]"
                              >
                                <button
                                  type="button"
                                  onClick={toggleExpand}
                                  className="mt-0.5 rounded p-0.5 text-[#616161] hover:bg-[#e1e1e1]"
                                  aria-label="Collapse conversation"
                                >
                                  <ChevronDownIcon size={13} />
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`truncate text-[13px] ${
                                        thread.hasUnread
                                          ? "font-semibold text-[#111]"
                                          : "font-medium text-[#242424]"
                                      }`}
                                    >
                                      {msg.from_name}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1 text-gray-400">
                                      {msg.has_attachments && <PaperclipIcon size={12} />}
                                      {msg.is_flagged && (
                                        <FlagIcon size={12} className="text-[#c50f1f]" />
                                      )}
                                      {msg.is_pinned && (
                                        <PinIcon size={12} className="text-[#0f6cbd]" />
                                      )}
                                    </div>
                                  </div>
                                  <div className="truncate text-[12px] text-[#424242]">
                                    {msg.subject}
                                  </div>
                                </div>
                              </div>

                              {/* Indented Follow-up Messages */}
                              <div className="space-y-px border-t border-[#ececec] bg-white">
                                {thread.messages.map((item) => {
                                  const itemSelected = item.id === selectedId;
                                  const isSent = item.folder === "sentitems";
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => selectMessage(item)}
                                      className={`relative flex w-full flex-col gap-0.5 border-b border-[#f3f3f3] py-2 pr-3 pl-8 text-left transition last:border-b-0 ${
                                        itemSelected
                                          ? "bg-[#ebf3fc] ring-1 ring-inset ring-[#b4d6fa]"
                                          : "hover:bg-[#f5f5f5]"
                                      }`}
                                    >
                                      {(itemSelected || !item.is_read) && (
                                        <span className="absolute top-0 bottom-0 left-0 w-[3px] bg-[#0f6cbd]" />
                                      )}
                                      <div className="flex items-center justify-between gap-2">
                                        <span
                                          className={`truncate text-[12.5px] ${
                                            item.is_read
                                              ? "font-medium text-[#242424]"
                                              : "font-semibold text-[#111]"
                                          }`}
                                        >
                                          {item.from_name}
                                        </span>
                                        <div className="flex shrink-0 items-center gap-1 text-gray-400">
                                          {item.has_attachments && <PaperclipIcon size={11} />}
                                          {item.is_flagged && (
                                            <FlagIcon size={11} className="text-[#c50f1f]" />
                                          )}
                                          {item.is_pinned && (
                                            <PinIcon size={11} className="text-[#0f6cbd]" />
                                          )}
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between gap-2">
                                        <p
                                          className={`truncate text-[11.5px] ${
                                            item.is_read
                                              ? "text-[#616161]"
                                              : "font-medium text-[#0f6cbd]"
                                          }`}
                                        >
                                          {item.body_preview}
                                        </p>
                                        {isSent ? (
                                          <span className="shrink-0 rounded bg-[#edebe9] px-1.5 py-0.5 text-[10px] font-medium text-[#605e5c]">
                                            Sent Items
                                          </span>
                                        ) : (
                                          <span className="shrink-0 text-[11px] text-[#616161]">
                                            {formatListTime(item.received_at)}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }

                        return (
                          <button
                            key={thread.key}
                            type="button"
                            onClick={() => selectMessage(msg)}
                            className={`relative flex w-full items-start gap-1.5 border-b border-[#f0f0f0] py-2.5 pr-3 ${
                              isMulti ? "pl-1.5" : "pl-3"
                            } text-left transition ${
                              selected || threadSelected
                                ? "bg-[#ebf3fc] ring-1 ring-inset ring-[#b4d6fa]"
                                : "hover:bg-[#f5f5f5]"
                            }`}
                          >
                            {(selected || threadSelected || thread.hasUnread) && (
                              <span className="absolute top-0 bottom-0 left-0 w-[3px] bg-[#0f6cbd]" />
                            )}
                            {isMulti && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={toggleExpand}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setExpandedThreads((prev) => ({
                                      ...prev,
                                      [thread.key]: !prev[thread.key],
                                    }));
                                  }
                                }}
                                className="mt-0.5 shrink-0 rounded p-0.5 text-[#616161] hover:bg-[#dce8f5]"
                                title="Expand conversation"
                                aria-label="Expand conversation"
                              >
                                <ChevronRightIcon size={13} />
                              </span>
                            )}
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  {msg.is_external && (
                                    <span className="shrink-0 rounded bg-[#edebe9] px-1 py-0.5 text-[10px] font-medium text-[#605e5c]">
                                      External
                                    </span>
                                  )}
                                  <span
                                    className={`truncate text-[13px] ${
                                      thread.hasUnread
                                        ? "font-semibold text-[#111]"
                                        : "font-normal text-[#242424]"
                                    }`}
                                  >
                                    {msg.from_name}
                                  </span>
                                  {isMulti && (
                                    <span className="shrink-0 rounded-full bg-[#e1e9f4] px-1.5 py-0.2 text-[10px] font-semibold text-[#0f548c]">
                                      {thread.messages.length}
                                    </span>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-1 text-gray-400">
                                  {msg.has_attachments && <PaperclipIcon size={12} />}
                                  {msg.is_flagged && (
                                    <FlagIcon size={12} className="text-[#c50f1f]" />
                                  )}
                                  {msg.is_pinned && (
                                    <PinIcon size={12} className="text-[#0f6cbd]" />
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`truncate text-[12.5px] ${
                                    thread.hasUnread
                                      ? "font-semibold text-[#0f6cbd]"
                                      : "text-[#424242]"
                                  }`}
                                >
                                  {msg.subject}
                                </span>
                                <span className="shrink-0 text-[11px] text-[#616161]">
                                  {formatListTime(msg.received_at)}
                                </span>
                              </div>

                              <p className="truncate text-[12px] text-[#616161]">
                                {msg.body_preview}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </section>

            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize mail list"
              onMouseDown={(e) => startResize("list", e)}
              title="Drag to resize mail list"
              className={`w-[5px] shrink-0 cursor-col-resize border-r border-[#e5e5e5] bg-white transition-colors hover:bg-[#0f6cbd]/40 ${
                activeResize === "list" ? "bg-[#0f6cbd]/60" : ""
              }`}
            />

            {/* Pane 3: Reading / New Mail Compose Pane */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#f5f5f5]">
              {sentToast && (
                <div className="mx-4 mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {sentToast}
                </div>
              )}
              <main className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
              {newMailOpen ? (
                <NewMailComposer
                  graphConnected={source === "graph"}
                  aiModel={status?.ai_model ?? null}
                  userName={profile?.display_name ?? null}
                  to={newMailDraft.to}
                  cc={newMailDraft.cc}
                  bcc={newMailDraft.bcc}
                  subject={newMailDraft.subject}
                  body={newMailDraft.body}
                  onChange={(patch) => setNewMailDraft((prev) => ({ ...prev, ...patch }))}
                  onDiscard={handleDiscardNewMail}
                  onSent={handleNewMailSent}
                  onDraftSaved={() => {
                    void loadFolderCounts();
                    if (folder === "drafts") void loadMessages("drafts", searchQuery);
                  }}
                />
              ) : !selectedEmail ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-gray-500">
                  <MailIcon size={40} className="text-gray-300" />
                  <p className="text-sm font-medium text-gray-600">Select an item to read</p>
                  <p className="text-xs text-gray-400">Nothing is selected.</p>
                </div>
              ) : (
                <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
                  {/* Subject Header + Summarize Pill */}
                  <div className="flex flex-wrap items-center gap-3 px-1">
                    <h1 className="text-xl font-semibold text-[#242424]">
                      {selectedEmail.subject}
                    </h1>
                    <button
                      type="button"
                      onClick={() => void runAi("summarize")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#d6d6d6] bg-white px-2.5 py-1 text-xs font-medium text-[#242424] shadow-xs hover:bg-[#f0f6ff] hover:text-[#0f6cbd]"
                    >
                      <SparkleIcon size={13} className="text-[#0f6cbd]" />
                      Summarize this email
                    </button>
                    <button
                      type="button"
                      onClick={() => void runAi("reply")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#d6d6d6] bg-white px-2.5 py-1 text-xs font-medium text-[#242424] shadow-xs hover:bg-[#f0f6ff] hover:text-[#0f6cbd]"
                    >
                      <ReplyIcon size={13} className="text-[#6b5b95]" />
                      AI Draft Reply
                    </button>
                  </div>

                  {/* Email Body Card */}
                  <article className="rounded-lg border border-[#e5e5e5] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
                    {/* Sender Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e5d5b7] text-sm font-semibold text-[#4e3f27]">
                          {initials(selectedEmail.from_name)}
                          <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#13a10e]" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#242424]">
                              {selectedEmail.from_name}
                            </span>
                            {selectedEmail.from_address && (
                              <span className="text-xs text-[#616161]">
                                &lt;{selectedEmail.from_address}&gt;
                              </span>
                            )}
                          </div>
                          {selectedEmail.to_recipients.length > 0 && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#424242]">
                              <span className="text-[#616161]">To:</span>
                              {selectedEmail.to_recipients.map((r, i) => (
                                <span
                                  key={`${r.address}-${i}`}
                                  className="inline-flex items-center gap-1"
                                >
                                  <span
                                    className={`inline-block h-2 w-2 rounded-full ${avatarColor(
                                      r.name || r.address,
                                    )}`}
                                  />
                                  {r.name || r.address}
                                  {i < selectedEmail.to_recipients.length - 1 ? ";" : ""}
                                </span>
                              ))}
                            </div>
                          )}
                          {selectedEmail.cc_recipients.length > 0 && (
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#424242]">
                              <span className="text-[#616161]">Cc:</span>
                              {selectedEmail.cc_recipients.map((r, i) => (
                                <span key={`${r.address}-${i}`}>
                                  {r.name || r.address}
                                  {i < selectedEmail.cc_recipients.length - 1 ? ";" : ""}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex items-center gap-3 text-xs text-[#424242]">
                          <button
                            type="button"
                            onClick={() => openComposer("Reply")}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[#f3f2f1]"
                          >
                            <ReplyIcon size={14} className="text-[#6b5b95]" />
                            Reply
                          </button>
                          <button
                            type="button"
                            onClick={() => openComposer("Reply all")}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[#f3f2f1]"
                          >
                            <ReplyAllIcon size={14} className="text-[#6b5b95]" />
                            Reply all
                          </button>
                          <button
                            type="button"
                            onClick={() => openComposer("Forward")}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-[#f3f2f1]"
                          >
                            <ForwardIcon size={14} className="text-[#0f6cbd]" />
                            Forward
                          </button>
                        </div>
                        <span className="text-xs text-[#616161]">
                          {formatFullTime(selectedEmail.received_at)}
                        </span>
                      </div>
                    </div>

                    {/* Flag indicator */}
                    {selectedEmail.is_flagged && (
                      <div className="mt-4 flex items-center gap-1.5 text-xs font-medium text-[#c50f1f]">
                        <FlagIcon size={13} />
                        Flagged
                      </div>
                    )}

                    {/* Attachment cards */}
                    {selectedEmail.attachments.length > 0 && (
                      <div className="mt-4 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {selectedEmail.attachments.map((att) => (
                            <div
                              key={att.name}
                              className="flex items-center gap-2.5 rounded-md border border-[#e0e0e0] bg-[#fafafa] px-3 py-2 text-xs hover:bg-[#f3f2f1]"
                            >
                              <div className="flex h-7 w-7 items-center justify-center rounded bg-[#107c41] text-[10px] font-bold text-white">
                                X
                              </div>
                              <div>
                                <div className="font-medium text-[#242424]">{att.name}</div>
                                <div className="text-[11px] text-[#616161]">{att.size_label}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-[#616161]">
                          <span>{selectedEmail.attachments.length} attachments</span>
                          <span className="inline-flex items-center gap-1 text-[#424242]">
                            <DownloadIcon size={12} /> Download all
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Body */}
                    <div className="mt-5 border-t border-[#f0f0f0] pt-4 text-[14px] leading-relaxed text-[#242424]">
                      {selectedEmail.body_html ? (
                        <iframe
                          title="Email content"
                          sandbox=""
                          srcDoc={wrapHtmlForIframe(selectedEmail.body_html)}
                          className={`h-[300px] w-full border-0 bg-white ${
                            activeResize ? "pointer-events-none" : ""
                          }`}
                        />
                      ) : (
                        <div className="whitespace-pre-wrap">{selectedEmail.body_text}</div>
                      )}
                    </div>
                  </article>

                  {/* Inline Reply Composer */}
                  {composerOpen && (
                    <section
                      ref={composerRef}
                      className="rounded-lg border border-[#c7e0f4] bg-white p-4 shadow-sm"
                    >
                      <div className="mb-2 flex items-center justify-between border-b border-[#f0f0f0] pb-2">
                        <div className="text-xs font-semibold text-[#0f548c]">
                          {composerMode === "Forward"
                            ? `Forward: ${selectedEmail.subject}`
                            : `${composerMode} to ${selectedEmail.from_name} <${selectedEmail.from_address}>`}
                        </div>
                        <button
                          type="button"
                          onClick={() => setComposerOpen(false)}
                          className="rounded p-1 text-gray-500 hover:bg-gray-100"
                          aria-label="Close composer"
                        >
                          <CloseIcon size={15} />
                        </button>
                      </div>
                      {composerMode === "Forward" && (
                        <div className="mb-2.5 flex items-center gap-2">
                          <label className="w-8 text-xs font-medium text-gray-600">To:</label>
                          <input
                            type="text"
                            value={composerTo}
                            onChange={(e) => setComposerTo(e.target.value)}
                            placeholder="recipient@company.com (comma-separated)"
                            className="flex-1 rounded-md border border-gray-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
                          />
                        </div>
                      )}
                      {composerError && (
                        <p className="mb-2 rounded bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                          {composerError}
                        </p>
                      )}
                      {composerNotice && (
                        <p className="mb-2 rounded bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                          {composerNotice}
                        </p>
                      )}
                      <textarea
                        value={composerBody}
                        onChange={(e) => setComposerBody(e.target.value)}
                        placeholder="Type your reply here or click 'AI Draft Reply' to generate one…"
                        className="h-36 w-full rounded-md border border-gray-300 p-3 text-sm leading-relaxed outline-none focus:border-[#0f6cbd] focus:ring-1 focus:ring-[#0f6cbd]"
                      />
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-gray-500">
                          {source === "graph"
                            ? "Sends via Microsoft Graph (requires Mail.Send scope)."
                            : "Sample mode: connect Graph with Mail.Send to send real replies."}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void runAi("reply", true)}
                            disabled={composerSending}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            <SparkleIcon size={13} className="text-[#0f6cbd]" />
                            Regenerate
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(composerBody);
                              setComposerError(null);
                              setComposerNotice("Reply copied to clipboard.");
                            }}
                            disabled={composerSending}
                            className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                          >
                            <CopyIcon size={13} />
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSendReply()}
                            disabled={composerSending || !composerBody.trim()}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#0f6cbd] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#115ea3] disabled:opacity-50"
                          >
                            <SendIcon size={13} />
                            {composerSending
                              ? "Sending…"
                              : composerMode === "Forward"
                                ? "Send Forward"
                                : `Send ${composerMode}`}
                          </button>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </main>

              {/* Bottom Open-Mail / Draft Tab Bar (matches New Outlook) */}
              {newMailOpen && (
                <div className="flex shrink-0 items-center gap-1 border-t border-[#e5e5e5] bg-[#f0f0f0] px-3 pt-1">
                  {selectedEmail && (
                    <button
                      type="button"
                      onClick={() => setNewMailOpen(false)}
                      className="max-w-[200px] truncate rounded-t-md px-3 py-1.5 text-xs text-[#424242] hover:bg-[#e5e5e5]"
                      title={selectedEmail.subject}
                    >
                      {selectedEmail.subject}
                    </button>
                  )}
                  <div className="flex max-w-[220px] items-center gap-2 rounded-t-md border border-b-0 border-[#e0e0e0] bg-white px-3 py-1.5 text-xs font-medium text-[#242424]">
                    <span className="truncate">{newMailDraft.subject.trim() || "(No subject)"}</span>
                    <button
                      type="button"
                      onClick={handleDiscardNewMail}
                      className="rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                      title="Close draft"
                      aria-label="Close draft"
                    >
                      <CloseIcon size={12} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Pane 4: Collapsible Right AI Assistant / Copilot Pane */}
            {aiPaneOpen && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize AI Assistant pane"
                onMouseDown={(e) => startResize("ai", e)}
                title="Drag to resize AI Assistant"
                className={`w-[5px] shrink-0 cursor-col-resize bg-[#f5f5f5] transition-colors hover:bg-[#0f6cbd]/40 ${
                  activeResize === "ai" ? "bg-[#0f6cbd]/60" : ""
                }`}
              />
            )}
            <AiPane
              open={aiPaneOpen}
              width={aiPaneWidth}
              tab={aiTab}
              status={status}
              includeHistory={includeHistory}
              loading={aiLoading}
              error={aiError}
              notice={aiNotice}
              usedHistory={aiUsedHistory}
              mode={aiMode}
              provider={aiProvider}
              summary={summary}
              draft={draft}
              hasSelectedEmail={Boolean(selectedEmail)}
              threadEmailCount={selectedThreadEmails.length}
              loadedEmails={effectiveMessages.map((m) => ({
                subject: m.subject,
                sender: { name: m.from_name, address: m.from_address },
                body_text: m.body_text || m.body_preview,
                conversation_id: m.conversation_id,
                message_id: m.id,
              }))}
              onClose={() => setAiPaneOpen(false)}
              onTabChange={setAiTab}
              onToggleHistory={setIncludeHistory}
              onRun={(t) => void runAi(t, true)}
              onSummarizeThread={() => void handleSummarizeThread()}
              onInsertDraft={handleInsertDraft}
            />
          </div>
        </div>
      </div>

      {/* Connect Graph Modal */}
      <GraphConfigModal
        open={settingsOpen}
        status={status}
        onClose={() => setSettingsOpen(false)}
        onUpdated={handleConfigUpdated}
      />
    </div>
  );
}
