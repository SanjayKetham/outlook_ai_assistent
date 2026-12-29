# Outlook AI Assistant

An Outlook-inspired web interface and FastAPI backend that connects to **Microsoft Graph** (mail reading, reply, reply-all, forward, and new mail) and a local **Ollama** (or any OpenAI-compatible) AI endpoint to summarize emails, draft replies, and compose new messages.

## Features
- **New Outlook-style UI:** Blue header bar with search, Fluent-style Home ribbon, collapsible Favorites and account folder panes, Focused/Other message list, reading pane with safe sandboxed HTML email rendering, and a collapsible **Copilot / AI Assistant** side pane.
- **Microsoft Graph integration:** Paste a Graph access token (and optional custom GET URL) in the UI or via `backend/.env`. Supports `Mail.Read` for viewing mail and `Mail.Send` for sending new mail, replies, reply-all, and forwards.
- **AI Assistant:** Summarizes emails (summary, key points, action items, deadlines), drafts editable replies (with optional thread history context), and composes brand-new emails from a short prompt. Uses in-memory caching for instant revisits and never sends emails automatically.
- **Safe fallback mode:** Loads clearly labelled sample emails when no Graph token is configured, and falls back gracefully if the AI endpoint is unavailable.

## Project Structure
- `backend/` — FastAPI API (`app/routers/`, `app/services/`, `app/models/`, `tests/`)
- `frontend/` — React + TypeScript + Vite + Tailwind CSS v4

## Getting Started

### Backend
```powershell
cd backend
python -m pip install -r requirements.txt
# Copy .env.example to .env and configure AI_BASE_URL / AI_MODEL (e.g. Ollama)
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser. Click **Connect Graph** to paste a Microsoft Graph access token (requires `Mail.Read`, and `Mail.Send` to send emails/replies).

## Running Tests
```powershell
cd backend
python -m pytest
```
