# LendLoop

> **Borrow what you need. Lend what you don't.**

Neighborhood tool-lending board with role-based access control and bidirectional, HMAC-signed n8n workflow automation.

## Tech Stack
- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide Icons
- **Auth:** Clerk
- **Backend & Database:** Convex (queries, mutations, HTTP endpoints)
- **Automation:** Self-hosted n8n (Docker Compose)
- **Testing:** Vitest

## Local Setup

### 1. Prerequisites
- Node.js 20+ and npm
- Docker Desktop (for local n8n)
- Free Clerk and Convex development accounts

### 2. Environment Variables
Copy `.env.example` to `.env.local` (and `.env` for Docker Compose):

```powershell
Copy-Item .env.example .env.local
Copy-Item .env.example .env
```

Fill in Clerk, Convex, and a generated 32-byte hex `LENDLOOP_WEBHOOK_SECRET` (set the same secret in Convex env vars and n8n credentials — never hardcode secrets in code or exported workflow JSON).

### 3. Install & Start App + Convex + n8n
```powershell
npm install
npx convex dev
docker compose up -d
npm run dev
```

- Next.js app: `http://localhost:3000`
- Local n8n UI: `http://localhost:5678`

## Architecture & Data Flow
1. **Public Board (`/`):** Unauthenticated visitors see a read-only list of available tools (`name` and `category` only — no owner PII) and a Clerk "Sign in to lend or borrow" CTA.
2. **Authenticated Workspace (`/dashboard`):** Users list tools, browse/filter available tools by category, request borrow date ranges, approve/decline incoming requests, and mark loans returned.
3. **Server-Enforced RBAC (Convex):** `admin` can remove any listing, inspect all loans, and mark lenders as `Trusted Lender`; `user` can only mutate their own listings or requests involving their own tools/borrowing. All checks live in Convex functions, not just UI state.
4. **Bidirectional n8n Workflows (`/n8n/workflows`):**
   - `request-notification.json`: Convex HTTP action/mutation sends an HMAC-SHA256 signed webhook to n8n when a borrow request is created or changes status.
   - `overdue-reminders.json`: Daily scheduled n8n workflow fetches overdue loans from a signed Convex HTTP endpoint, sends borrower reminders, and writes reminder status back idempotently using an `idempotencyKey`.
   - `error-handler.json`: Captures workflow failures cleanly so runs never fail silently.

## Security & Data-Minimization Decisions
- **Public data minimization:** Public queries strip `ownerId`, names, emails, and notes — exposing only `name` and `category`.
- **Server-side RBAC:** Every Convex mutation/query validates Clerk identity (`ctx.auth.getUserIdentity()`) and enforces ownership or `admin` role at the database boundary.
- **Bidirectional HMAC-SHA256 signatures:** Outbound Convex → n8n webhooks and inbound n8n → Convex write-backs sign payloads with `X-LendLoop-Signature` and `X-LendLoop-Timestamp` to block spoofing and replay attacks.
- **Idempotent write-backs:** `automationEvents.idempotencyKey` prevents duplicate reminder records on n8n retries.
- **Secret isolation:** All tokens/keys reside in `.env.local`, Convex deployment secrets, and n8n credential stores — never in source code or exported workflow JSON.

## Production Hardening Notes
- **Secrets & Key Rotation:** Store production `LENDLOOP_WEBHOOK_SECRET` in Convex production environment variables and managed secret storage; rotate keys periodically.
- **n8n Hosting & Persistence:** Deploy n8n behind HTTPS with a reverse proxy, managed Postgres (instead of SQLite), queue mode with Redis for reliability, and alerting (Slack/PagerDuty) attached to `error-handler.json`.
- **Rate Limiting & Audit Retention:** Add edge rate limiting on Convex HTTP endpoints and retain immutable `automationEvents` logs with PII minimization for compliance auditing.
