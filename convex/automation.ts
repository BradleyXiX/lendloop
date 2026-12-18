import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { buildIdempotencyKey } from "./lib/hmac";

export const loanTriggerValidator = v.union(
  v.literal("request_created"),
  v.literal("request_approved"),
  v.literal("request_declined"),
  v.literal("loan_returned"),
);

export const listOverdueLoansForN8n = internalQuery({
  args: {
    asOfDate: v.string(),
  },
  handler: async (ctx, args) => {
    const overdueLoans = await ctx.db
      .query("loanRequests")
      .withIndex("by_status_and_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", args.asOfDate),
      )
      .collect();

    const results = [];
    for (const loan of overdueLoans) {
      const [tool, borrower, owner] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
        ctx.db.get(loan.ownerId),
      ]);

      results.push({
        loanRequestId: loan._id,
        toolName: tool?.name ?? "Tool",
        endDate: loan.endDate,
        borrowerName: borrower?.name ?? "Neighbor",
        borrowerEmail: borrower?.email ?? "",
        ownerName: owner?.name ?? "Neighbor",
        reminderCount: loan.reminderCount,
        lastReminderSentAt: loan.lastReminderSentAt ?? null,
        suggestedIdempotencyKey: buildIdempotencyKey(
          "overdue_reminder",
          loan._id,
          args.asOfDate,
        ),
      });
    }

    return results;
  },
});

export const recordAutomationEventIdempotent = internalMutation({
  args: {
    loanRequestId: v.id("loanRequests"),
    eventType: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder"),
      v.literal("workflow_error"),
    ),
    idempotencyKey: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    summary: v.string(),
    updateReminderCounters: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();

    if (existing) {
      return {
        ok: true as const,
        duplicate: true as const,
        notFound: false as const,
        eventId: existing._id,
      };
    }

    const loan = await ctx.db.get(args.loanRequestId);
    if (!loan) {
      return {
        ok: false as const,
        duplicate: false as const,
        notFound: true as const,
        eventId: null,
      };
    }

    const now = Date.now();
    const eventId = await ctx.db.insert("automationEvents", {
      loanRequestId: loan._id,
      eventType: args.eventType,
      idempotencyKey: args.idempotencyKey,
      status: args.status,
      summary: args.summary.slice(0, 300),
      createdAt: now,
    });

    if (args.updateReminderCounters && args.status === "sent") {
      await ctx.db.patch(loan._id, {
        lastReminderSentAt: now,
        reminderCount: loan.reminderCount + 1,
        updatedAt: now,
      });
    }

    return {
      ok: true as const,
      duplicate: false as const,
      notFound: false as const,
      eventId,
    };
  },
});

export const getLoanWebhookPayload = internalQuery({
  args: {
    loanRequestId: v.id("loanRequests"),
    trigger: loanTriggerValidator,
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanRequestId);
    if (!loan) {
      return null;
    }

    const [tool, owner, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.ownerId),
      ctx.db.get(loan.borrowerId),
    ]);

    return {
      event: args.trigger,
      loanRequestId: loan._id,
      toolName: tool?.name ?? "Tool",
      toolCategory: tool?.category ?? "other",
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      ownerName: owner?.name ?? "Neighbor",
      ownerEmail: owner?.email ?? "",
      borrowerName: borrower?.name ?? "Neighbor",
      borrowerEmail: borrower?.email ?? "",
      idempotencyKey: buildIdempotencyKey(
        "request_notification",
        loan._id,
        `${args.trigger}:${loan.updatedAt}`,
      ),
    };
  },
});
