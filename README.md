# LendLoop

> **Borrow what you need. Lend what you don't.**

Neighborhood tool-lending board with server-enforced role-based access control (RBAC), public data minimization, and bidirectional HMAC-SHA256 n8n workflow automation.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Auth:** Clerk (`@clerk/nextjs`)
- **Backend & Database:** Convex (queries, mutations, internal actions, HTTP router)
- **Automation:** Self-hosted n8n (Docker Compose)
- **Testing:** Vitest

## Local Setup

### 1. Prerequisites
- Node.js 20+ and npm
- Docker Desktop (for local n8n)
- Free Clerk and Convex development accounts

### 2. Install Dependencies
```powershell
npm install
```

### 3. Configure Clerk & Convex
1. In your free **Clerk** dev dashboard:
   - Create a JWT Template named **`convex`** (built-in Convex template) and copy its Issuer URL (`CLERK_JWT_ISSUER_DOMAIN`).
   - Copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
2. Copy `.env.example` to `.env.local` and `.env`:
   ```powershell
   Copy-Item .env.example .env.local
   Copy-Item .env.example .env
   ```
3. Generate a 32-byte hex webhook secret:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Initialize Convex dev and sync your schema/functions:
   ```powershell
   npx convex dev
   ```
5. Set the same environment variables in your Convex deployment (`npx convex env set ...`):
   ```powershell
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-clerk-instance.clerk.accounts.dev"
   npx convex env set LENDLOOP_WEBHOOK_SECRET "<your-32-byte-hex-secret>"
   npx convex env set N8N_REQUEST_WEBHOOK_URL "http://host.docker.internal:5678/webhook/lendloop-request-event"
   ```
   *(Optional)* Promote your account to `admin` after first sign-in:
   ```powershell
   npx convex run users:promoteToAdmin '{"email":"you@example.com"}'
   ```

### 4. Start n8n & Next.js App
```powershell
docker compose up -d
npm run dev
```
- Next.js app: `http://localhost:3000`
- Local n8n UI: `http://localhost:5678`

Import the 3 sanitized workflows from `n8n/workflows/` (`request-notification.json`, `overdue-reminders.json`, `error-handler.json`) and activate them in n8n (see `n8n/workflows/README.md`).

## Verification Gates
```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

## Architecture & Data Flow
1. **Public Board (`/`):** Unauthenticated visitors hit `tools.listPublicAvailable`, which strictly strips `ownerId`, emails, descriptions, conditions, and notes — returning ONLY `{ _id, name, category }` for `status === "available"`, alongside a Clerk `"Sign in to lend or borrow"` CTA.
2. **Authenticated Workspace (`/dashboard`):**
   - **Browse Tools:** Category filters, search, `Trusted Lender` badges, and Borrow date-range modal (`startDate <= endDate`).
   - **My Listings / My Requests / Incoming Requests:** Create/edit/archive listings, approve/decline borrow requests, mark loans returned, and inspect live automation status badges (`Reminder sent ...`, `Notification sent ...`).
   - **Admin Tab (`role === "admin"`):** Remove any listing, inspect all loans/overdue status, mark loans returned, and toggle `Trusted Lender` status.
3. **Server-Enforced RBAC (`convex/lib/auth.ts` & `convex/lib/rbac.ts`):** Every authenticated Convex query/mutation verifies `ctx.auth.getUserIdentity()` and enforces ownership or `admin` role at the database boundary — never UI-only hiding.
4. **Bidirectional HMAC-SHA256 n8n Integration:**
   - **Outbound (`convex/notifications.ts`):** `loans.requestBorrow`, `loans.respond`, and `loans.markReturned` schedule signed webhooks (`X-LendLoop-Signature: v1=<hex>` and `X-LendLoop-Timestamp`) over `timestamp + "." + rawBody` with bounded retries.
   - **Inbound (`convex/http.ts`):** `GET /n8n/overdue-loans` and `POST /n8n/reminder-status` verify constant-time HMAC-SHA256 signatures within a 300-second replay window and write `automationEvents` idempotently via `automationEvents.by_idempotency_key`.

## Production Hardening Notes
- **Secrets & Key Rotation:** Store production `LENDLOOP_WEBHOOK_SECRET` in Convex production environment variables and managed secret storage; rotate keys periodically.
- **n8n Hosting & Persistence:** Deploy n8n behind HTTPS with a reverse proxy, managed Postgres (instead of SQLite), queue mode with Redis, and external alerting (Slack/PagerDuty) attached to `error-handler.json`.
- **Rate Limiting & Audit Retention:** Add edge rate limiting on Convex HTTP endpoints and retain immutable `automationEvents` logs with PII minimization for compliance auditing.
