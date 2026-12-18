import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/auth";

export const removeAnyTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "archived") {
      throw new Error("Tool not found.");
    }

    const now = Date.now();
    await ctx.db.patch(tool._id, {
      status: "archived",
      updatedAt: now,
    });

    const relatedLoans = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool", (q) => q.eq("toolId", tool._id))
      .collect();

    for (const loan of relatedLoans) {
      if (loan.status === "pending") {
        await ctx.db.patch(loan._id, {
          status: "declined",
          updatedAt: now,
        });
      }
    }

    return tool._id;
  },
});

export const listAllLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const loans = await ctx.db.query("loanRequests").order("desc").collect();
    const todayUtc = new Date().toISOString().slice(0, 10);
    const userCache = new Map<Id<"users">, Doc<"users"> | null>();
    const toolCache = new Map<Id<"tools">, Doc<"tools"> | null>();

    const getUser = async (userId: Id<"users">) => {
      if (!userCache.has(userId)) {
        userCache.set(userId, await ctx.db.get(userId));
      }
      return userCache.get(userId) ?? null;
    };

    const getTool = async (toolId: Id<"tools">) => {
      if (!toolCache.has(toolId)) {
        toolCache.set(toolId, await ctx.db.get(toolId));
      }
      return toolCache.get(toolId) ?? null;
    };

    const results = [];
    for (const loan of loans) {
      const [tool, owner, borrower, latestEvent] = await Promise.all([
        getTool(loan.toolId),
        getUser(loan.ownerId),
        getUser(loan.borrowerId),
        ctx.db
          .query("automationEvents")
          .withIndex("by_loan_request", (q) => q.eq("loanRequestId", loan._id))
          .order("desc")
          .first(),
      ]);

      results.push({
        _id: loan._id,
        toolId: loan.toolId,
        toolName: tool?.name ?? "Removed tool",
        toolCategory: tool?.category ?? "other",
        ownerName: owner?.name ?? "Neighbor",
        ownerTrustedLender: owner?.trustedLender ?? false,
        borrowerName: borrower?.name ?? "Neighbor",
        startDate: loan.startDate,
        endDate: loan.endDate,
        status: loan.status,
        isOverdue: loan.status === "approved" && loan.endDate < todayUtc,
        reminderCount: loan.reminderCount,
        lastReminderSentAt: loan.lastReminderSentAt ?? null,
        latestAutomation: latestEvent
          ? {
              eventType: latestEvent.eventType,
              status: latestEvent.status,
              summary: latestEvent.summary,
              createdAt: latestEvent.createdAt,
            }
          : null,
        createdAt: loan.createdAt,
      });
    }

    return results;
  },
});

export const listAllTools = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const tools = await ctx.db.query("tools").order("desc").collect();
    const activeTools = tools.filter((tool) => tool.status !== "archived");
    const ownerCache = new Map<Id<"users">, Doc<"users"> | null>();

    const results = [];
    for (const tool of activeTools) {
      let owner = ownerCache.get(tool.ownerId);
      if (owner === undefined) {
        owner = await ctx.db.get(tool.ownerId);
        ownerCache.set(tool.ownerId, owner);
      }

      results.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        status: tool.status,
        ownerId: tool.ownerId,
        ownerName: owner?.name ?? "Neighbor",
        ownerTrustedLender: owner?.trustedLender ?? false,
        createdAt: tool.createdAt,
      });
    }

    return results;
  },
});

export const listAllUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const users = await ctx.db.query("users").order("desc").collect();
    return users.map((user) => ({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
      createdAt: user.createdAt,
    }));
  },
});

export const toggleTrustedLender = mutation({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new Error("User not found.");
    }

    const nextValue = !target.trustedLender;
    await ctx.db.patch(target._id, {
      trustedLender: nextValue,
    });

    return {
      userId: target._id,
      trustedLender: nextValue,
    };
  },
});
