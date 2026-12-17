# n8n Workflows

Exported n8n workflow JSON files for LendLoop (Phase 4):
- `request-notification.json` — Receives HMAC-signed webhook events from Convex on borrow request creation/status change, verifies signature, and notifies the relevant user using minimal fields.
- `overdue-reminders.json` — Scheduled daily workflow that fetches overdue loans from Convex via signed HTTP endpoint, sends borrower reminders, and writes reminder status back idempotently with an `idempotencyKey`.
- `error-handler.json` — Error workflow capturing failed runs with visibility and retry context.

All secrets live in `.env` and n8n credential stores — never in exported JSON files.
