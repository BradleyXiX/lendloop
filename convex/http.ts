import { httpRouter } from "convex/server";
import { z } from "zod";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction } from "./_generated/server";
import {
  HEADER_SIGNATURE,
  HEADER_TIMESTAMP,
  verifyWebhookSignature,
} from "./lib/hmac";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const reminderStatusSchema = z.object({
  loanRequestId: z.string().min(1),
  idempotencyKey: z.string().min(1).max(200),
  status: z.enum(["sent", "failed", "skipped"]),
  summary: z.string().min(1).max(300),
  eventType: z
    .enum(["request_notification", "overdue_reminder", "workflow_error"])
    .default("overdue_reminder"),
});

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await verifyWebhookSignature({
      rawBody: "",
      signatureHeader: request.headers.get(HEADER_SIGNATURE),
      timestampHeader: request.headers.get(HEADER_TIMESTAMP),
      secret: process.env.LENDLOOP_WEBHOOK_SECRET,
    });

    if (!auth.ok) {
      return jsonResponse({ error: "Unauthorized", reason: auth.reason }, 401);
    }

    const url = new URL(request.url);
    const asOfParam = url.searchParams.get("asOf");
    if (asOfParam !== null && !ISO_DATE_PATTERN.test(asOfParam)) {
      return jsonResponse(
        { error: "Invalid asOf date parameter; expected YYYY-MM-DD." },
        400,
      );
    }

    const asOfDate = asOfParam ?? new Date().toISOString().slice(0, 10);
    const loans = await ctx.runQuery(
      internal.automation.listOverdueLoansForN8n,
      { asOfDate },
    );

    return jsonResponse(
      {
        asOfDate,
        count: loans.length,
        loans,
      },
      200,
    );
  }),
});

http.route({
  path: "/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await verifyWebhookSignature({
      rawBody,
      signatureHeader: request.headers.get(HEADER_SIGNATURE),
      timestampHeader: request.headers.get(HEADER_TIMESTAMP),
      secret: process.env.LENDLOOP_WEBHOOK_SECRET,
    });

    if (!auth.ok) {
      return jsonResponse({ error: "Unauthorized", reason: auth.reason }, 401);
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    const parsed = reminderStatusSchema.safeParse(rawJson);
    if (!parsed.success) {
      return jsonResponse(
        { error: "Validation failed", issues: parsed.error.issues },
        400,
      );
    }

    try {
      const result = await ctx.runMutation(
        internal.automation.recordAutomationEventIdempotent,
        {
          loanRequestId: parsed.data.loanRequestId as Id<"loanRequests">,
          eventType: parsed.data.eventType,
          idempotencyKey: parsed.data.idempotencyKey,
          status: parsed.data.status,
          summary: parsed.data.summary,
          updateReminderCounters: parsed.data.eventType === "overdue_reminder",
        },
      );

      if (result.notFound) {
        return jsonResponse({ error: "Loan request not found." }, 404);
      }

      return jsonResponse(
        {
          ok: true,
          duplicate: result.duplicate,
          eventId: result.eventId,
        },
        200,
      );
    } catch {
      return jsonResponse({ error: "Invalid loanRequestId." }, 400);
    }
  }),
});

export default http;
