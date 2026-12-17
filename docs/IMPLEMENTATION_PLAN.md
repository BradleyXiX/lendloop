# LendLoop — Implementation Plan

## Goal
Ship Fluence International's take-home assignment (**LendLoop**) cleanly, securely, and fast — with server-enforced RBAC, data-minimized public views, bidirectional HMAC-signed n8n workflows, automated tests, and thorough documentation.

## Phase 1: Environment, Auth & RBAC Foundation
- Install dependencies (`npm install`) and initialize Clerk + Convex dev projects (`npx convex dev`).
- Configure Clerk JWT template for Convex (`convex/auth.config.ts`) and wrap Next.js App Router with `ClerkProvider` + `ConvexProviderWithClerk`.
- Implement `convex/lib/auth.ts`:
  - `upsertCurrentUser` mutation to sync Clerk user into `users` (`role: "user"` default; explicit admin promotion helper/seed).
  - `requireUser(ctx)` and `requireAdmin(ctx)` guards used by every authenticated query/mutation.

## Phase 2: Convex Queries & Mutations (Server-Enforced RBAC)
- **Public (unauthenticated):**
  - `tools.listPublicAvailable`: returns ONLY `{ _id, name, category }` for `status === "available"` (zero owner PII, zero internal IDs exposed as contacts).
- **Authenticated User:**
  - `tools.listCatalog`: filterable by category, includes `status` and `trustedLender` badge.
  - `tools.create`, `tools.update`, `tools.remove`: enforce `tool.ownerId === user._id` (unless `admin` on delete).
  - `loans.requestBorrow`: validates date range (`startDate <= endDate`), prevents borrowing own tool, creates `pending` loan request, schedules outbound n8n webhook action.
  - `loans.respond` (`approve` / `decline`): strictly `loan.ownerId === user._id`; `approve` marks tool `on_loan` and triggers n8n webhook notification.
  - `loans.markReturned`: owner or admin marks loan `returned` and restores tool to `available`.
  - `loans.myListings`, `loans.myRequests`, `loans.incomingRequests`: include recent `automationEvents` summary (e.g., `"Reminder sent 2 days ago"`).
- **Admin Only:**
  - `admin.removeAnyTool`, `admin.listAllLoans`, `admin.toggleTrustedLender`.

## Phase 3: Minimal, Clean UI (Next.js App Router)
- `/` (Public Board): `LendLoop` branding, tagline `"Borrow what you need. Lend what you don't."`, read-only available tools (`name` + `category`), and Clerk `"Sign in to lend or borrow"` CTA.
- `/dashboard`: Category filter, tool availability cards + Borrow date-range modal, tabs for `Browse Tools`, `My Listings`, `My Requests`, `Incoming Requests` (with automation status badges), and `Admin` tab (visible only to `role === "admin"`).

## Phase 4: Bidirectional HMAC-SHA256 n8n Integration
- Implement `convex/lib/hmac.ts`: constant-time HMAC-SHA256 signature generation and verification over `timestamp + "." + rawBody` with 5-minute replay window.
- Implement `convex/http.ts`:
  - `GET /n8n/overdue-loans` (verifies `X-LendLoop-Signature` + `X-LendLoop-Timestamp`, returns minimal overdue loan fields needed for reminder).
  - `POST /n8n/reminder-status` (verifies signature, checks `automationEvents.by_idempotency_key` so retries never duplicate records, updates `loanRequests.lastReminderSentAt` & `reminderCount`).
- Implement `convex/notifications.ts` internal action to send HMAC-signed webhook requests to `N8N_REQUEST_WEBHOOK_URL` with bounded retries.
- Build and export 3 workflows in Docker n8n (`docker compose up -d`) to `n8n/workflows/`:
  1. `request-notification.json` (Webhook → HMAC verify → minimal-field notification/mock log, retry on failure)
  2. `overdue-reminders.json` (Daily Cron → signed `GET /n8n/overdue-loans` → notify borrower → signed idempotent `POST /n8n/reminder-status`)
  3. `error-handler.json` (Error Trigger → logs/alerts failed workflow + execution ID so nothing fails silently)

## Phase 5: Tests, Docs & Submission
- Add Vitest unit tests (`src/lib/__tests__/`) covering HMAC signing/verification, replay window rejection, RBAC helper rules, and idempotency key formatting.
- Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- Push complete repo to `https://github.com/BradleyXiX/lendloop`.
- Send application email to `techjobs@fluencetraining.com` with:
  - GitHub repo link + portfolio (`https://bradleychiwo.netlify.app/`) + 1–2 bonus projects (`InsightScraper`, `SupportGenius AI`)
  - Healthcare security/privacy note
  - Required keyword **`pineapple`** included naturally in the email.
