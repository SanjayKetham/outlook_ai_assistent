# Microsoft 365 AI Assistant - Project Architecture

## Executive Summary

This document provides the complete architecture for an enterprise-level Microsoft 365 AI Assistant that integrates Outlook and Teams using Microsoft Graph API and AI capabilities.

---

## 1. System Architecture Overview

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                     │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │           Next.js Frontend (TypeScript + Ant Design)            │   │
│  │   - Dashboard Components    - Email Views                     │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTPS/REST
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         API LAYER                                        │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │              FastAPI Backend (Python)                           │   │
│  │   ┌─────────────┬─────────────┬─────────────┬─────────────┐    │   │
│  │   │   Auth      │   Graph     │   Outlook   │   Teams     │    │   │
│  │   │   Service   │   Service   │   Service   │   Service   │    │   │
│  │   └─────────────┴─────────────┴─────────────┴─────────────┘    │   │
│  │   ┌─────────────┬─────────────┬─────────────┐                  │   │
│  │   │   AI        │   Email     │   Config    │                  │   │
│  │   │   Service   │   Processor │   Manager   │                  │   │
│  │   └─────────────┴─────────────┴─────────────┘                  │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ OAuth 2.0 + HTTPS
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      EXTERNAL SERVICES                                   │
│  ┌──────────────────────┐  ┌──────────────────┐  ┌─────────────────┐  │
│  │  Microsoft Graph API │  │  AI Provider     │  │  Azure AD/      │  │
│  │  (Outlook, Teams)    │  │  (Configurable)  │  │  Entra ID       │  │
│  └──────────────────────┘  └──────────────────┘  └─────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Architecture Principles

| Principle | Description |
|-----------|-------------|
| **Separation of Concerns** | Each service has a single responsibility |
| **Dependency Injection** | Loose coupling for testability |
| **Configuration-Driven** | Environment-based configuration |
| **Security-First** | Tokens never exposed to frontend |
| **Provider Agnostic** | AI provider can be swapped |

---

## 2. Folder Structure

```
outlook_ai_assistent/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                 # FastAPI application entry point
│   │   ├── config.py               # Configuration management
│   │   │
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   ├── security.py         # Token handling, encryption
│   │   │   └── exceptions.py       # Custom exceptions
│   │   │
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── auth_service.py     # Authentication & token management
│   │   │   ├── graph_service.py    # Microsoft Graph API client
│   │   │   ├── outlook_service.py  # Outlook-specific operations
│   │   │   ├── teams_service.py    # Teams-specific operations (Phase 2)
│   │   │   ├── ai_service.py       # AI provider abstraction
│   │   │   └── email_processor.py  # Email processing logic
│   │   │
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── email.py            # Email data models
│   │   │   ├── user.py             # User profile models
│   │   │   ├── ai_response.py      # AI response models
│   │   │   └── common.py           # Shared models
│   │   │
│   │   ├── routers/
│   │   │   ├── __init__.py
│   │   │   ├── auth.py             # Auth endpoints
│   │   │   ├── outlook.py          # Outlook endpoints
│   │   │   ├── teams.py            # Teams endpoints (Phase 2)
│   │   │   └── ai.py               # AI endpoints
│   │   │
│   │   └── utils/
│   │       ├── __init__.py
│   │       └── helpers.py          # Utility functions
│   │
│   ├── tests/
│   │   ├── __init__.py
│   │   ├── conftest.py             # Test fixtures
│   │   ├── test_auth.py
│   │   ├── test_outlook.py
│   │   └── test_ai.py
│   │
│   ├── requirements.txt
│   ├── .env.example
│   └── README.md
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx            # Dashboard home
│   │   │   ├── inbox/
│   │   │   │   └── page.tsx        # Inbox view
│   │   │   ├── ai-assistant/
│   │   │   │   └── page.tsx        # AI assistant view
│   │   │   └── settings/
│   │   │       └── page.tsx        # Settings view
│   │   │
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   └── DashboardLayout.tsx
│   │   │   ├── email/
│   │   │   │   ├── EmailList.tsx
│   │   │   │   ├── EmailItem.tsx
│   │   │   │   ├── EmailDetail.tsx
│   │   │   │   └── EmailFilters.tsx
│   │   │   ├── ai/
│   │   │   │   ├── SummaryCard.tsx
│   │   │   │   └── ActionItems.tsx
│   │   │   └── charts/
│   │   │       ├── EmailStats.tsx
│   │   │       └── ActivityChart.tsx
│   │   │
│   │   ├── services/
│   │   │   ├── api.ts              # API client
│   │   │   ├── outlook.ts          # Outlook API calls
│   │   │   └── ai.ts               # AI API calls
│   │   │
│   │   ├── types/
│   │   │   ├── index.ts
│   │   │   ├── email.ts
│   │   │   └── api.ts
│   │   │
│   │   ├── hooks/
│   │   │   ├── useEmails.ts
│   │   │   └── useAI.ts
│   │   │
│   │   └── utils/
│   │       ├── formatters.ts
│   │       └── constants.ts
│   │
│   ├── public/
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.js
│   └── .env.example
│
├── docs/
│   ├── API_REFERENCE.md
│   ├── AUTHENTICATION_FLOW.md
│   ├── GRAPH_API_ENDPOINTS.md
│   └── SECURITY_CONSIDERATIONS.md
│
├── scripts/
│   ├── setup.ps1                   # Windows setup script
│   └── test-token.ps1              # Token testing script
│
├── .gitignore
├── README.md
└── PROJECT_ARCHITECTURE.md
```

---

## 3. Microsoft Graph API Endpoints

### 3.1 Outlook Endpoints (Phase 1)

| Endpoint | Method | Purpose | Permission |
|----------|--------|---------|------------|
| `https://graph.microsoft.com/v1.0/me` | GET | User profile | `User.Read` |
| `https://graph.microsoft.com/v1.0/me/messages` | GET | List emails | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/messages/{id}` | GET | Get email details | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/mailFolders` | GET | List mail folders | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages` | GET | Inbox messages | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/messages?$search="{query}"` | GET | Search emails | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/messages?$filter=receivedDateTime ge {date}` | GET | Filter by date | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/messages?$filter=isRead eq false` | GET | Unread emails | `Mail.Read` |
| `https://graph.microsoft.com/v1.0/me/messages?$filter=importance eq 'high'` | GET | High importance | `Mail.Read` |

### 3.2 Teams Endpoints (Phase 2 - Research Only)

| Endpoint | Method | Purpose | Permission |
|----------|--------|---------|------------|
| `https://graph.microsoft.com/v1.0/me/chats` | GET | List chats | `Chat.Read` |
| `https://graph.microsoft.com/v1.0/me/chats/{id}/messages` | GET | Chat messages | `Chat.Read` |
| `https://graph.microsoft.com/v1.0/me/joinedTeams` | GET | Joined teams | `Team.ReadBasic` |
| `https://graph.microsoft.com/v1.0/teams/{id}/channels` | GET | Team channels | `Channel.ReadBasic` |
| `https://graph.microsoft.com/v1.0/me/events` | GET | Calendar events | `Calendars.Read` |
| `https://graph.microsoft.com/v1.0/me/events/{id}` | GET | Event details | `Calendars.Read` |

### 3.3 Query Parameters Reference

```http
# Select specific fields
GET /me/messages?$select=id,subject,from,receivedDateTime,isRead,importance

# Expand sender details
GET /me/messages?$expand=from($select=displayName,emailAddress)

# Order by date (newest first)
GET /me/messages?$orderby=receivedDateTime desc

# Pagination
GET /me/messages?$top=20&$skip=20

# Combined query
GET /me/messages?
  $select=id,subject,from,receivedDateTime,isRead,importance
  &$orderby=receivedDateTime desc
  &$top=50
  &$filter=isRead eq false
```

---

## 4. Authentication Flow

### 4.1 Current State: Graph Explorer Token (Temporary)

```
┌──────────────┐     ┌─────────────────┐     ┌──────────────┐
│   Developer  │────▶│  Graph Explorer │────▶│  Graph API   │
│   (Browser)  │     │  (Microsoft)    │     │  (Backend)   │
└──────────────┘     └─────────────────┘     └──────────────┘
       │                      │                      │
       │ 1. Sign in           │                      │
       │─────────────────────▶│                      │
       │                      │                      │
       │ 2. Access token      │                      │
       │◀─────────────────────│                      │
       │                      │                      │
       │ 3. Copy token        │                      │
       │────────────────────────────────────────────▶│
       │                      │    4. Use in         │
       │                      │    Authorization     │
       │                      │    header            │
```

**Token Storage (Development Only):**
```bash
# backend/.env
GRAPH_ACCESS_TOKEN="eyJ0eXAiOiJKV1QiLCJub..."
GRAPH_TOKEN_EXPIRY="2024-01-15T14:30:00Z"
```

### 4.2 Target State: MSAL Authentication (Production)

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Frontend   │     │   Backend    │     │  Entra ID    │     │  Graph API   │
│   (Next.js)  │     │  (FastAPI)   │     │  (Azure AD)  │     │  (Microsoft) │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
       │                    │                    │                    │
       │ 1. Login Request   │                    │                    │
       │───────────────────▶│                    │                    │
       │                    │                    │                    │
       │                    │ 2. Auth Request    │                    │
       │                    │───────────────────▶│                    │
       │                    │                    │                    │
       │                    │ 3. Redirect to     │                    │
       │                    │    Microsoft Login │                    │
       │                    │◀───────────────────│                    │
       │                    │                    │                    │
       │ 4. Redirect User   │                    │                    │
       │◀───────────────────│                    │                    │
       │   to Microsoft     │                    │                    │
       │─────────────────────────────────────────────────────────────▶│
       │                    │                    │                    │
       │ 5. Auth Code       │                    │                    │
       │───────────────────▶│                    │                    │
       │                    │                    │                    │
       │                    │ 6. Token Request   │                    │
       │                    │───────────────────▶│                    │
       │                    │                    │                    │
       │                    │ 7. Access Token    │                    │
       │                    │◀───────────────────│                    │
       │                    │   + Refresh Token  │                    │
       │                    │                    │                    │
       │                    │ 8. Store Token     │                    │
       │                    │   Securely         │                    │
       │                    │                    │                    │
       │                    │ 9. API Request     │                    │
       │                    │   + Access Token  ─────────────────────▶│
       │                    │                    │                    │
       │                    │ 10. Response       │                    │
       │                    │◀────────────────────────────────────────│
       │                    │                    │                    │
       │ 11. Data Response  │                    │                    │
       │◀───────────────────│                    │                    │
```

### 4.3 Token Refresh Strategy

```python
# Pseudocode for token management
class TokenManager:
    def get_valid_token():
        if current_token and not is_expired():
            return current_token
        elif refresh_token:
            return refresh_access_token()
        else:
            raise AuthenticationRequired()
```

---

## 5. Required API Permissions

### 5.1 Minimum Permissions (Phase 1 - Outlook)

| Permission | Type | Purpose |
|------------|------|---------|
| `User.Read` | Delegated | Read user profile |
| `Mail.Read` | Delegated | Read user emails |

### 5.2 Extended Permissions (Phase 2 - Teams)

| Permission | Type | Purpose |
|------------|------|---------|
| `Chat.Read` | Delegated | Read Teams chats |
| `Channel.ReadBasic.All` | Delegated | Read channel info |
| `Team.ReadBasic.All` | Delegated | Read team info |
| `Calendars.Read` | Delegated | Read calendar events |

### 5.3 Permission Consent Levels

```
┌─────────────────────────────────────────────────────────────────┐
│ Permission Consent Levels                                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  User Consent (No Admin Required):                              │
│  - User.Read                                                    │
│  - Mail.Read (personal mailbox)                                 │
│                                                                 │
│  Admin Consent Required:                                        │
│  - Mail.Read (shared mailboxes)                                 │
│  - Chat.Read                                                    │
│  - Channel.ReadBasic.All                                        │
│  - Team.ReadBasic.All                                           │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. Development Roadmap

### Phase 1: Foundation & Outlook Integration (Weeks 1-3)

#### Week 1: Setup & Understanding
- [ ] Project scaffolding (backend + frontend)
- [ ] Environment configuration
- [ ] Graph Explorer token testing
- [ ] Basic API connectivity tests
- [ ] User profile retrieval

#### Week 2: Outlook Core Features
- [ ] Email list retrieval
- [ ] Email detail view
- [ ] Search functionality
- [ ] Date/sender filtering
- [ ] Unread/important email flags

#### Week 3: Frontend Dashboard
- [ ] Dashboard layout (Ant Design)
- [ ] Email list component
- [ ] Email detail view
- [ ] Search and filter UI
- [ ] Basic statistics

### Phase 2: AI Integration (Weeks 4-6)

#### Week 4: AI Service Setup
- [ ] AI provider abstraction layer
- [ ] Configuration for provider selection
- [ ] Basic summarization endpoint
- [ ] Response streaming

#### Week 5: Email Processing
- [ ] Email content extraction
- [ ] AI summarization
- [ ] Action item extraction
- [ ] Category classification

#### Week 6: AI Results UI
- [ ] Summary and action-item display

### Phase 3: Teams Integration (Weeks 7-9)

#### Week 7: Teams API Research
- [ ] Permission requirements
- [ ] Admin consent process
- [ ] API endpoint testing
- [ ] Licensing verification

#### Week 8: Teams Data Retrieval
- [ ] Chat messages
- [ ] Channel messages
- [ ] Meeting information

#### Week 9: Teams Dashboard
- [ ] Teams insights panel
- [ ] Meeting summaries
- [ ] Unified view with Outlook

### Phase 4: Production Readiness (Weeks 10-12)

#### Week 10: Authentication Migration
- [ ] Entra ID app registration
- [ ] MSAL implementation
- [ ] Token refresh logic
- [ ] Secure token storage

#### Week 11: Security & Testing
- [ ] Security audit
- [ ] Unit tests
- [ ] Integration tests
- [ ] Error handling

#### Week 12: Documentation & Deployment
- [ ] API documentation
- [ ] Deployment guide
- [ ] User documentation
- [ ] Production deployment

---

## 7. Security Considerations

### 7.1 Token Security

| Risk | Mitigation |
|------|------------|
| Token exposure | Never store in frontend code |
| Token leakage | Use environment variables |
| Token expiration | Implement refresh logic |
| Token interception | HTTPS only |

### 7.2 Data Protection

```
┌─────────────────────────────────────────────────────────────────┐
│ Data Protection Layers                                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  1. Transport Layer                                             │
│     - HTTPS/TLS for all communications                          │
│     - Certificate validation                                    │
│                                                                 │
│  2. Application Layer                                           │
│     - Input validation                                          │
│     - Output encoding                                           │
│     - Rate limiting                                             │
│                                                                 │
│  3. Data Layer                                                  │
│     - No email content in logs                                  │
│     - Minimal data retention                                    │
│     - Secure token storage                                      │
│                                                                 │
│  4. Access Layer                                                │
│     - Authentication required                                   │
│     - Authorization checks                                      │
│     - Audit logging                                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.3 Security Checklist

- [ ] Tokens stored in environment variables only
- [ ] No tokens in source code or version control
- [ ] HTTPS enforced for all endpoints
- [ ] CORS properly configured
- [ ] Rate limiting implemented
- [ ] Input validation on all endpoints
- [ ] Error messages don't leak sensitive data
- [ ] Logging excludes sensitive information
- [ ] Regular dependency updates
- [ ] Security headers configured

---

## 8. System Workflow

### 8.1 Email Retrieval Flow

```
User Action → Frontend → API Route → Auth Service → Graph Service → Microsoft Graph
     │            │          │            │              │                │
     │            │          │            │              │                │
     │◀───────────┴──────────┴────────────┴──────────────┴────────────────│
     │                            Response Data                           │
     │                                                                    │
     │◀───────────────────────────────────────────────────────────────────│
                          Render Email List
```

### 8.2 AI Summarization Flow

```
User Request → Frontend → AI Route → Email Processor → AI Service → LLM Provider
     │            │         │            │               │              │
     │            │         │            │               │              │
     │            │         │◀───────────┴───────────────┴──────────────│
     │            │         │            Email Content                  │
     │            │         │                                           │
     │            │         │─────────────────────────────────────────▶│
     │            │         │            Summary Request                │
     │            │         │                                           │
     │            │         │◀──────────────────────────────────────────│
     │            │         │            Summary JSON                   │
     │            │         │                                           │
     │◀───────────┴─────────┴───────────────────────────────────────────│
                          Render Summary
```

---

## 9. API Request/Response Examples

### 8.3 Data Storage Decision (No Database for Now)

The Graph Explorer R&D flow does not need a database. Microsoft Graph is the source of truth for email content, and the dashboard is a read-only view of it. Add storage only when a feature cannot be answered from Graph alone.

| Need | Database needed? | Why |
|------|------------------|-----|
| List/read/search emails | No | Graph returns the data |
| Summarize / extract action items | No | Computed on request, returned in the response |
| Dashboard counts (unread, important) | No | Computed from one or two Graph calls |
| "Mark as read", "save to folder", send | No | Write directly through Graph |
| Cache a large mailbox list between calls | Optional | Speed only; invalidate on change |
| Track user notes, saved views, or annotations | Yes | Data that Graph does not hold |
| Audit log of AI usage | Optional | Separate concern; append-only log |

If you later add user notes or saved filters, use a small store (SQLite for a single-user R&D build, PostgreSQL when deployed). Do not copy email bodies into it by default; store only what the feature needs.

### 9.1 Get User Profile

**Request:**
```http
GET https://graph.microsoft.com/v1.0/me
Authorization: Bearer {access_token}
```

**Response:**
```json
{
  "id": "user-id",
  "displayName": "John Doe",
  "mail": "john.doe@company.com",
  "userPrincipalName": "john.doe@company.com",
  "jobTitle": "Software Engineer"
}
```

### 9.2 Get Emails

**Request:**
```http
GET https://graph.microsoft.com/v1.0/me/messages?$select=id,subject,from,receivedDateTime,isRead,importance&$orderby=receivedDateTime desc&$top=20
Authorization: Bearer {access_token}
```

**Response:**
```json
{
  "@odata.context": "https://graph.microsoft.com/v1.0/$metadata#users('user-id')/messages",
  "value": [
    {
      "id": "AAMkAGI2...",
      "subject": "Project Update",
      "from": {
        "emailAddress": {
          "name": "Jane Smith",
          "address": "jane.smith@company.com"
        }
      },
      "receivedDateTime": "2024-01-15T10:30:00Z",
      "isRead": false,
      "importance": "normal"
    }
  ]
}
```

### 9.3 AI Summary Request

**Request:**
```http
POST /api/ai/summarize
Content-Type: application/json

{
  "email_id": "AAMkAGI2...",
  "email_content": "Email body text...",
  "task": "summarize"
}
```

**Response:**
```json
{
  "summary": "Key points from the email...",
  "action_items": ["Task 1", "Task 2"],
  "deadlines": ["2024-01-20"],
  "category": "project_update",
  "priority": "high"
}
```

---

## 10. Error Handling Strategy

### 10.1 Error Types

| Error Type | HTTP Code | Handling |
|------------|-----------|----------|
| Authentication Required | 401 | Redirect to login |
| Token Expired | 401 | Refresh token |
| Permission Denied | 403 | Show permission error |
| Resource Not Found | 404 | Show not found message |
| Rate Limited | 429 | Retry after delay |
| Server Error | 500 | Log and show generic error |

### 10.2 Error Response Format

```json
{
  "error": {
    "code": "TOKEN_EXPIRED",
    "message": "Authentication token has expired",
    "details": "Please re-authenticate",
    "retry_after": 300
  }
}
```

---

## 11. Testing Strategy

### 11.1 Unit Tests

- Service layer tests
- Model validation tests
- Utility function tests

### 11.2 Integration Tests

- API endpoint tests
- Graph API integration tests
- Authentication flow tests

### 11.3 E2E Tests

- User workflow tests
- Dashboard interaction tests
- AI feature tests

---

## 12. Next Steps

1. **Review this architecture** with your team
2. **Get necessary permissions** from IT admin
3. **Set up development environment**
4. **Start Phase 1, Week 1** tasks

---

## Document Control

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-01-15 | AI Assistant | Initial architecture |
