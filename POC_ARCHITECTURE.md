# Outlook AI Assistant — POC Architecture (v2: React add-in)

**Scope:** One Outlook add-in, two features (summarize, draft reply), one backend, one AI call per click.
**Target:** Working demo by Thursday noon (31 Dec 2026). Deliberately narrow.
**Supersedes** the broad enterprise roadmap in `PROJECT_ARCHITECTURE.md`.

---

## 1. Goal and Non-Goals

Build an Outlook add-in that a user opens while reading an email and uses to get a summary and a draft reply they review before sending.

**In scope (P0)**
- Add-in loads in Outlook and shows a task pane.
- Read the currently open email (subject, sender, body) — via Office.js, not Graph.
- Summarize the current email through the backend and AI.
- Generate a reply draft from the current email plus a small, capped amount of related history.
- Insert the draft into Outlook's reply window; the user reviews and sends manually.

**Out of scope**
- Dashboard, charts, analytics, inbox browsing.
- Teams, calendar, meetings.
- Database, or any stored email content.
- Automatic sending — the app never sends.
- Multi-user deployment, SSO hardening, enterprise rollout.
- Copilot/Chat API integration — research only, not part of this POC.

One-day constraint means the product is "one button, one result, visible". Feature two reuses the same pipeline with a different prompt and response shape.

---

## 2. Architecture

```
Outlook (desktop/web)
  │  user clicks a ribbon button
  ▼
Outlook Add-in — Office.js task pane
  React + TypeScript + Tailwind (built to static assets, served over HTTPS)
  │  1. reads the current item with Office.js
  │  2. POSTs subject/sender/body to the backend
  ▼
Python FastAPI backend
  │  • cleans content (signatures, quoted replies)
  │  • selects a capped slice of related history (Graph, optional)
  │  • builds the prompt, calls the configured AI provider, validates JSON
  ▼
Company-approved AI endpoint (Copilot or approved LLM)
  │
  ▼
Structured JSON ──► task pane renders summary or draft text
                        │
                        └─ "Insert draft" → Office.js createReply + set body
                              │
                              ▼
                           Outlook compose window (user edits, user sends)
```

**Design rules**
- The add-in reads the current item with Office.js. It does not need Graph to know which email is open.
- The backend owns prompting, cleaning, and response validation. The front end never calls the AI provider.
- The backend is the only place credentials live.
- No database. Graph is the source of truth; results are computed per request.
- Every AI response is schema-validated before it reaches the UI. Invalid output is an error, not a broken screen.

---

## 3. Frontend: React + TypeScript + Tailwind

**Is plain HTML/CSS wrong?** No. A task pane is just web content, so plain HTML/CSS/JS works fine and is a legitimate fallback. React is the better fit here because the pane has stateful interactions — loading, error, switching between summarize and reply, inserting a draft — and those are easier to keep consistent in components. The real risk is not the framework, it is the build/deploy plumbing.

**Is Tailwind correct?** Yes, with a caveat: compile it at build time (PostCSS/Vite) and ship the generated CSS. Do not load Tailwind from a CDN script in an add-in — task panes run under host security restrictions, and runtime third-party scripts are the wrong dependency for a corporate demo. Build-time Tailwind keeps CSS small and deterministic. If Tailwind setup eats your day, drop it and use plain CSS with React; the add-in does not depend on Tailwind.

**Trade-offs to accept**
- **Narrow pane.** Task panes are only a few hundred pixels wide. Design single-column, short labels, no hover-only controls. Dashboard grids and wide tables will look broken.
- **Skip Ant Design.** It is dashboard-oriented and heavy for a pane. Use small components or a minimal set.
- **Extra build step.** React + Tailwind add a build and an HTTPS/serving step. That is where the day can go — treat it as the first task, not the last.

**Structure (Vite + React + TS + Tailwind)**

```
outlook_addin/
├── manifest.xml              # Mail host, commands, SourceLocation
├── package.json
├── vite.config.ts
├── tailwind.config.js        # build-time only
├── tsconfig.json
├── src/
│   ├── taskpane/
│   │   ├── index.html
│   │   ├── main.tsx          # React entry, Office.onReady
│   │   ├── App.tsx           # summarize / reply views
│   │   ├── api.ts            # calls the backend only
│   │   ├── office.ts         # Office.js: read item, create reply
│   │   └── styles.css        # Tailwind entry
│   └── components/
│       ├── SummaryView.tsx
│       ├── DraftView.tsx
│       └── ErrorBanner.tsx
└── assets/
```

Manifest notes — confirm against current Microsoft docs before writing it:
- Declare the Mail host, the button/command, and the task pane URL.
- `SourceLocation` points at the built, HTTPS-served task pane.
- Commands map to functions in your command code; the ribbon button invokes them.
- Development needs a trusted HTTPS certificate so sideloading works; production needs IT approval and a valid host/cert.

---

## 4. Backend

```
backend/app/
├── main.py                 # FastAPI app, router registration
├── config.py               # env-driven settings (AI endpoint, timeout, limits)
├── core/
│   ├── security.py         # token handling; never log tokens
│   └── exceptions.py       # typed errors (AI unavailable, invalid JSON, upstream failure)
├── services/
│   ├── graph_service.py    # Graph HTTP client, pagination, retry/backoff
│   ├── outlook_service.py  # message/folder helpers
│   ├── history_service.py  # selects a small number of related messages
│   ├── email_processor.py  # strip signatures/quotes, normalize text, truncate
│   ├── ai_service.py       # provider interface, timeout, JSON validation
│   ├── summarizer.py       # summary prompt + output mapping
│   └── reply_generator.py  # reply prompt + output mapping
├── models/
│   ├── email.py
│   └── ai_response.py
├── routers/
│   ├── outlook.py
│   └── ai.py               # /api/ai/summarize, /api/ai/draft-reply
└── utils/helpers.py
```

One job per module:
- `email_processor` — clean and size content before it reaches the model. This controls cost and latency.
- `history_service` — return a capped, relevant subset, never the mailbox.
- `ai_service` — one provider boundary, configurable base URL/key/model, hard timeout, schema validation, at most one retry on malformed output.
- `summarizer` / `reply_generator` — prompt and mapping only. No transport, no cleaning.

**Endpoint shapes (not final contracts)**
- `POST /api/ai/summarize` with `{ subject, sender, body, history? }` → `{ summary, key_points[], action_items[], deadlines[] }`.
- `POST /api/ai/draft-reply` with the same input plus `{ tone?, include_history: true }` → `{ body, action_items[] }`. Decide plain text vs simple HTML and document it.

**History rules**
- Default: current email only. History is opt-in.
- Cap: small fixed message count and small total character budget, configured not hard-coded in prompts.
- Selection: same thread if available → same sender → recent → keyword relevance on subject.
- Never send the full mailbox. Attachments only if a feature explicitly needs them.

---

## 5. Workflows

### A. Summarize
1. User opens an email, clicks **Summarize Email**.
2. Add-in reads the current item via Office.js (subject, from, body).
3. Add-in POSTs to the backend.
4. Backend cleans the body, optionally adds a capped history slice, calls AI, validates JSON.
5. Task pane renders summary, key points, action items, deadlines.
6. On failure (AI down, timeout, invalid JSON, auth expired), show a specific message plus retry.

```json
{
  "summary": "The sender is requesting software access.",
  "key_points": [
    "Access is required for project development",
    "Confirmation is requested"
  ],
  "action_items": [
    "Verify access request",
    "Provide an update to the sender"
  ],
  "deadlines": []
}
```

### B. Draft reply
1. User clicks **AI Draft Reply** on an email or in reply.
2. Add-in reads the current item and sends it to the backend.
3. Backend fetches a capped set of related history (same thread/sender, recent, keyword-relevant).
4. Backend cleans everything, selects the most relevant slice, builds a reply prompt.
5. AI returns a draft body plus action items.
6. Add-in inserts the draft into Outlook's reply window via Office.js; the user edits and sends.
7. The app never sends.

If history retrieval fails, still generate from the current email. Degrade gracefully instead of blocking the button.

---

## 6. Authentication

Two layers, kept separate:

1. **User → add-in identity.** The add-in acts for the signed-in Outlook user; the backend uses a delegated token for that mailbox. If your environment requires the add-in to obtain tokens itself, follow Microsoft's current MSAL/Office add-in guidance — including Nested App Authentication where documented for add-ins calling Graph from a backend. Confirm the current requirements with the docs and your IT team; this area changes and the specifics matter.
2. **Backend → AI provider.** Configured credential on the server only. If none is available, show "AI not configured" and do not fake a result.

**POC constraint, stated plainly:** one delegated token for one mailbox is fine for a solo demo and is not a multi-user design. Label it R&D-only, store it in env vars, replace it before deployment.

**Graph Explorer tokens** are temporary and only for early manual tests. Do not build the demo around one; if it must be pasted manually, say so in the demo script.

**Drafts:** using Office.js to create the reply keeps the write inside Outlook and avoids adding Graph write scopes to the backend. Verify the exact Office.js APIs and any scope implications against current docs before relying on this.

---

## 7. Permissions (verify against current docs)

| Need | Path | Notes |
|------|------|-------|
| Read current open email | Office.js (`Office.context.mailbox.item`) | No Graph call for the current item |
| Read related history | Graph, delegated mail read | Smallest scope that covers reading the user's mail; confirm exact name |
| Create reply draft | Office.js compose item | Keeps write in client; verify scope implications |
| Send | Not used by the app | User sends manually |

Start read-only where possible; add write scopes only when a feature needs them and prefer the client-side path. Admin consent may be required by tenant policy for mail scopes — a consent error is an IT/tenant issue, not a code bug.

---

## 8. One-Day Plan

Assumes: Outlook with sideloading works, the backend starts locally, and an AI endpoint is available (or a documented fallback). Time is for one developer.

| Block | Task | Gate |
|-------|------|------|
| 0:00–0:45 | Scaffold Vite + React + TS + Tailwind, build, serve over HTTPS with a trusted dev cert, sideload, hello pane | **Gate 1:** add-in loads. If this fails, stop and fix it — everything depends on it |
| 0:45–2:00 | Read current email via Office.js; render subject/sender/body | **Gate 2:** real email content, no AI involved |
| 2:00–3:15 | Backend: config, AI client with timeout, schema validation, mock/fallback if AI unconfigured | **Gate 3:** endpoint returns valid JSON for a fake email |
| 3:15–4:30 | Wire **Summarize** end to end: loading, error, empty states | **Gate 4:** real summary from a real email |
| 4:30–6:00 | **Draft Reply**: capped history, reply prompt, insert into compose via Office.js | **Gate 5:** draft appears in compose; user can edit and send manually |
| 6:00–7:30 | Test matrix, error paths, cleanup, demo script | **Gate 6:** demo runs twice without manual fixes |
| 7:30–8:30 | Buffer / polish / notes | — |

**Sequencing rule:** feature one works before feature two starts. If the day runs late, ship summarize as the demo and leave draft-insert as a documented stretch. A reliable one-feature demo beats a broken two-feature one.

**Dependencies that can break the day (decide early)**
- **AI availability/licensing.** If no approved endpoint is available by the morning gate, the fallback is a rule-based summary (key sentences, action-like lines) to prove UI and data flow, clearly labelled not-AI. Do not present rule-based output as AI-generated.
- **Sideloading/deployment policy.** Corporate policy may block sideloading; the demo then needs an approved deployment path — an IT dependency, not a coding task.
- **Consent/permissions.** If mail scopes need admin consent and it is not granted, history may be limited; current-email reading should still work.

**Done means:** add-in loads from a manifest; summarize works on a real email with structured output; draft reply appears in compose and is not sent automatically; errors are explainable to a non-engineer; one-page note on what was built, what was stubbed, what needs IT approval.

---

## 9. Testing Scenarios

1. Add-in loads; ribbon button opens the pane; no console errors.
2. Current email read: subject, sender, body correct for a normal email.
3. Summarize: valid JSON, readable summary, correct action items on a simple email.
4. Summarize: long email — output within limits and the key ask is not lost (manual check).
5. Summarize: email with quotes/signatures — cleaned content, summary not polluted by quoted history.
6. Draft reply: appears in compose, plausible tone, user can edit and send manually; app sends nothing.
7. Draft reply with history available and with retrieval failing — still produces a draft from the current email.
8. AI unavailable/timeout — clear error, retry works, no partial result shown as success.
9. Malformed AI output (simulated) — validation rejects it; user sees an error, not garbage.
10. Narrow-pane layout: no clipped controls, buttons reachable without hover.

---

## 10. Security

- Tokens/credentials server-side only; never in the add-in bundle, logs, or URLs.
- HTTPS only; trusted dev cert; validate manifest host and SourceLocation.
- Least privilege: read mail where possible; no send permission in the app.
- Data minimization: send only what the task needs; cap history size and total characters; do not persist email content.
- Treat AI output as untrusted text: validate against a schema before display; do not execute it; sanitize if HTML must be rendered.
- Simple per-session throttle to avoid runaway AI cost.
- Errors: generic to the user, detailed server-side with no secrets or message bodies in logs.
- Secrets in gitignored env vars; rotate anything exposed; if a token leaks, re-authenticate/revoke.

---

## 11. Open Questions (resolve before the day)

1. Is an approved AI endpoint available and licensed for this account today? (Decides whether Gate 3 is real AI or a labelled fallback.)
2. Can the add-in be sideloaded for the demo, or is an approved deployment/IT ticket required?
3. Which Outlook clients must be supported (desktop Windows, web, Mac)? Behavior and constraints differ.
4. Reply inserted into compose, or shown as text for copy/paste? Insert is better UX; verify the Office.js path works in your client version.
5. Does tenant policy permit the mail scopes needed for history, and is admin consent available?
