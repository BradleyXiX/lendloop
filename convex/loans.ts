import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireUser } from "./lib/auth";
import {
  assertCanMarkLoanReturned,
  assertCanRequestBorrow,
  assertCanRespondToLoan,
  validateBorrowDateRange,
} from "./lib/rbac";

async function getLatestAutomationEvent(
  ctx: QueryCtx,
  loanRequestId: Id<"loanRequests">,
) {
  const event = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan_request", (q) => q.eq("loanRequestId", loanRequestId))
    .order("desc")
    .first();

  if (!event) {
    return null;
  }

  return {
    eventType: event.eventType,
    status: event.status,
    summary: event.summary,
    createdAt: event.createdAt,
  };
}

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    validateBorrowDateRange(args.startDate, args.endDate);

    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "archived") {
      throw new Error("Tool not found.");
    }

    assertCanRequestBorrow(user, tool);

    const existingBorrowerLoans = await ctx.db
      .query("loanRequests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();

    const alreadyPending = existingBorrowerLoans.some(
      (loan) => loan.toolId === tool._id && loan.status === "pending",
    );
    if (alreadyPending) {
      throw new Error("You already have a pending request for this tool.");
    }

    const trimmedNote = args.note?.trim();
    if (trimmedNote && trimmedNote.length > 400) {
      throw new Error("Request note must be 400 characters or fewer.");
    }

    const now = Date.now();
    const loanRequestId = await ctx.db.insert("loanRequests", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: user._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      note: trimmedNote || undefined,
      reminderCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.sendRequestEventWebhook,
      {
        loanRequestId,
        trigger: "request_created",
      },
    );

    return loanRequestId;
  },
});

export const respond = mutation({
  args: {
    loanRequestId: v.id("loanRequests"),
    decision: v.union(v.literal("approve"), v.literal("decline")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanRequestId);
    if (!loan) {
      throw new Error("Loan request not found.");
    }

    assertCanRespondToLoan(user, loan);

    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.status === "archived") {
      throw new Error("Tool is no longer available.");
    }

    const now = Date.now();
    if (args.decision === "approve") {
      if (tool.status !== "available") {
        throw new Error("Tool is already on loan.");
      }

      await ctx.db.patch(tool._id, {
        status: "on_loan",
        updatedAt: now,
      });
      await ctx.db.patch(loan._id, {
        status: "approved",
        updatedAt: now,
      });

      const otherRequests = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .collect();

      for (const other of otherRequests) {
        if (other._id !== loan._id && other.status === "pending") {
          await ctx.db.patch(other._id, {
            status: "declined",
            updatedAt: now,
          });
        }
      }

      await ctx.scheduler.runAfter(
        0,
        internal.notifications.sendRequestEventWebhook,
        {
          loanRequestId: loan._id,
          trigger: "request_approved",
        },
      );

      return { loanRequestId: loan._id, status: "approved" as const };
    }

    await ctx.db.patch(loan._id, {
      status: "declined",
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(
      0,
      internal.notifications.sendRequestEventWebhook,
      {
        loanRequestId: loan._id,
        trigger: "request_declined",
      },
    );
    return { loanRequestId: loan._id, status: "declined" as const };
  },
});

export const markReturned = mutation({
  args: {
    loanRequestId: v.id("loanRequests"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanRequestId);
    if (!loan) {
      throw new Error("Loan request not found.");
    }

    assertCanMarkLoanReturned(user, loan);

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "returned",
      updatedAt: now,
    });

    const tool = await ctx.db.get(loan.toolId);
    if (tool && tool.status !== "archived") {
      await ctx.db.patch(tool._id, {
        status: "available",
        updatedAt: now,
      });
    }

    await ctx.scheduler.runAfter(
      0,
      internal.notifications.sendRequestEventWebhook,
      {
        loanRequestId: loan._id,
        trigger: "loan_returned",
      },
    );

    return { loanRequestId: loan._id, status: "returned" as const };
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const ownedTools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();

    const activeTools = ownedTools.filter((tool) => tool.status !== "archived");
    const results = [];

    for (const tool of activeTools) {
      const loans = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
        .order("desc")
        .collect();

      const pendingRequestCount = loans.filter(
        (loan) => loan.status === "pending",
      ).length;
      const activeLoanDoc = loans.find((loan) => loan.status === "approved");
      const latestLoan = activeLoanDoc ?? loans[0] ?? null;

      let activeLoan = null;
      if (activeLoanDoc) {
        const borrower = await ctx.db.get(activeLoanDoc.borrowerId);
        activeLoan = {
          loanRequestId: activeLoanDoc._id,
          borrowerName: borrower?.name ?? "Neighbor",
          startDate: activeLoanDoc.startDate,
          endDate: activeLoanDoc.endDate,
          reminderCount: activeLoanDoc.reminderCount,
          lastReminderSentAt: activeLoanDoc.lastReminderSentAt ?? null,
        };
      }

      const latestAutomation = latestLoan
        ? await getLatestAutomationEvent(ctx, latestLoan._id)
        : null;

      results.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        status: tool.status,
        createdAt: tool.createdAt,
        pendingRequestCount,
        activeLoan,
        latestAutomation,
      });
    }

    return results;
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loanRequests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();

    const results = [];
    for (const loan of loans) {
      const [tool, owner, latestAutomation] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.ownerId),
        getLatestAutomationEvent(ctx, loan._id),
      ]);

      results.push({
        _id: loan._id,
        toolId: loan.toolId,
        toolName: tool?.name ?? "Removed tool",
        toolCategory: tool?.category ?? "other",
        toolCondition: tool?.condition ?? "good",
        ownerName: owner?.name ?? "Neighbor",
        ownerTrustedLender: owner?.trustedLender ?? false,
        startDate: loan.startDate,
        endDate: loan.endDate,
        status: loan.status,
        note: loan.note ?? null,
        reminderCount: loan.reminderCount,
        lastReminderSentAt: loan.lastReminderSentAt ?? null,
        latestAutomation,
        createdAt: loan.createdAt,
      });
    }

    return results;
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loanRequests")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();

    const results = [];
    for (const loan of loans) {
      const [tool, borrower, latestAutomation] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
        getLatestAutomationEvent(ctx, loan._id),
      ]);

      results.push({
        _id: loan._id,
        toolId: loan.toolId,
        toolName: tool?.name ?? "Removed tool",
        toolCategory: tool?.category ?? "other",
        borrowerName: borrower?.name ?? "Neighbor",
        startDate: loan.startDate,
        endDate: loan.endDate,
        status: loan.status,
        note: loan.note ?? null,
        reminderCount: loan.reminderCount,
        lastReminderSentAt: loan.lastReminderSentAt ?? null,
        latestAutomation,
        createdAt: loan.createdAt,
      });
    }

    return results;
  },
});
