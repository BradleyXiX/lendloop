import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { loanTriggerValidator } from "./automation";
import { signWebhookPayload } from "./lib/hmac";

const RETRY_BACKOFFS_MS = [500, 1500];

const TRIGGER_LABELS = {
  request_created: "Borrow request created",
  request_approved: "Borrow request approved",
  request_declined: "Borrow request declined",
  loan_returned: "Loan marked returned",
} as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const sendRequestEventWebhook = internalAction({
  args: {
    loanRequestId: v.id("loanRequests"),
    trigger: loanTriggerValidator,
  },
  handler: async (ctx, args) => {
    const payload = await ctx.runQuery(
      internal.automation.getLoanWebhookPayload,
      {
        loanRequestId: args.loanRequestId,
        trigger: args.trigger,
      },
    );

    if (!payload) {
      return;
    }

    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL?.trim();
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET?.trim();

    if (!webhookUrl || !secret) {
      await ctx.runMutation(
        internal.automation.recordAutomationEventIdempotent,
        {
          loanRequestId: args.loanRequestId,
          eventType: "request_notification",
          idempotencyKey: payload.idempotencyKey,
          status: "skipped",
          summary:
            "Outbound webhook skipped: N8N_REQUEST_WEBHOOK_URL or LENDLOOP_WEBHOOK_SECRET not configured.",
        },
      );
      return;
    }

    const rawBody = JSON.stringify(payload);
    let lastError = "Unknown delivery error";

    for (let attempt = 0; attempt <= RETRY_BACKOFFS_MS.length; attempt += 1) {
      try {
        const signed = await signWebhookPayload(rawBody, secret);
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...signed.headers,
          },
          body: rawBody,
          signal: AbortSignal.timeout(5000),
        });

        if (response.ok) {
          await ctx.runMutation(
            internal.automation.recordAutomationEventIdempotent,
            {
              loanRequestId: args.loanRequestId,
              eventType: "request_notification",
              idempotencyKey: payload.idempotencyKey,
              status: "sent",
              summary: `${TRIGGER_LABELS[args.trigger]} notification delivered to n8n.`,
            },
          );
          return;
        }

        lastError = `HTTP ${response.status} ${response.statusText}`.trim();
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error";
      }

      const backoff = RETRY_BACKOFFS_MS[attempt];
      if (backoff !== undefined) {
        await sleep(backoff);
      }
    }

    await ctx.runMutation(
      internal.automation.recordAutomationEventIdempotent,
      {
        loanRequestId: args.loanRequestId,
        eventType: "request_notification",
        idempotencyKey: payload.idempotencyKey,
        status: "failed",
        summary: `Webhook delivery failed after 3 attempts: ${lastError}`,
      },
    );
  },
});
