# n8n Workflows

Exported n8n workflow JSON files for LendLoop (Phase 4):

- `request-notification.json` — Receives HMAC-SHA256 signed webhook events (`POST /webhook/lendloop-request-event`) from Convex on borrow request creation/approval/decline/return, verifies `X-LendLoop-Signature` and `X-LendLoop-Timestamp` (300s replay window), and formats/dispatches minimal notification fields.
- `overdue-reminders.json` — Scheduled daily workflow (09:00 UTC) that signs `GET ${CONVEX_SITE_URL}/n8n/overdue-loans`, fetches overdue loans with retries, dispatches borrower reminders, and writes reminder status back idempotently via signed `POST ${CONVEX_SITE_URL}/n8n/reminder-status` using `suggestedIdempotencyKey`.
- `error-handler.json` — Global `Error Trigger` workflow capturing failed runs with workflow/execution/node context while stripping credentials/headers so runs never fail silently.

## Importing & Wiring Locally

1. Ensure `.env` has `CONVEX_SITE_URL` and `LENDLOOP_WEBHOOK_SECRET` (matching the same `LENDLOOP_WEBHOOK_SECRET` set in Convex env vars).
2. Start n8n: `docker compose up -d` and open `http://localhost:5678`.
3. Import all 3 JSON files from `n8n/workflows/`.
4. Activate `LendLoop Error Handler`, `LendLoop Request Notification`, and `LendLoop Overdue Reminders`.
5. In Convex env vars, set `N8N_REQUEST_WEBHOOK_URL=http://host.docker.internal:5678/webhook/lendloop-request-event` (or `http://localhost:5678/webhook/lendloop-request-event` when testing from host) and `LENDLOOP_WEBHOOK_SECRET=<same-secret>`.

All secrets live in `.env`, Convex deployment env vars, and n8n credential stores — never in exported JSON files.
