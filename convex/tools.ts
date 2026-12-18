import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import {
  assertCanDeleteTool,
  assertCanMutateTool,
  sanitizePublicTools,
} from "./lib/rbac";
import { toolCategory, toolCondition } from "./schema";

function validateToolText(
  value: string,
  fieldName: string,
  maxLength: number,
): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(`${fieldName} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${fieldName} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

/**
 * Unauthenticated public board query: exposes ONLY { _id, name, category } for available tools.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const availableTools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "available"))
      .order("desc")
      .collect();

    return sanitizePublicTools(availableTools);
  },
});

export const listCatalog = query({
  args: {
    category: v.optional(toolCategory),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    const rawTools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .order("desc")
          .collect()
      : await ctx.db.query("tools").order("desc").collect();

    const searchNeedle = args.search?.trim().toLowerCase() ?? "";
    const activeTools = rawTools.filter((tool) => {
      if (tool.status === "archived") {
        return false;
      }
      if (!searchNeedle) {
        return true;
      }
      return (
        tool.name.toLowerCase().includes(searchNeedle) ||
        tool.description.toLowerCase().includes(searchNeedle)
      );
    });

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
        description: tool.description,
        status: tool.status,
        ownerName: owner?.name ?? "Neighbor",
        trustedLender: owner?.trustedLender ?? false,
        isOwnTool: tool.ownerId === user._id,
        createdAt: tool.createdAt,
      });
    }

    return results;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const name = validateToolText(args.name, "Tool name", 100);
    const description = validateToolText(args.description, "Description", 500);
    const now = Date.now();

    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      status: "available",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(toolCategory),
    condition: v.optional(toolCondition),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "archived") {
      throw new Error("Tool not found.");
    }

    assertCanMutateTool(user, tool.ownerId);

    const patch: Partial<Doc<"tools">> = {
      updatedAt: Date.now(),
    };
    if (args.name !== undefined) {
      patch.name = validateToolText(args.name, "Tool name", 100);
    }
    if (args.category !== undefined) {
      patch.category = args.category;
    }
    if (args.condition !== undefined) {
      patch.condition = args.condition;
    }
    if (args.description !== undefined) {
      patch.description = validateToolText(args.description, "Description", 500);
    }

    await ctx.db.patch(tool._id, patch);
    return tool._id;
  },
});

export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.status === "archived") {
      throw new Error("Tool not found.");
    }

    assertCanDeleteTool(user, tool.ownerId);

    if (user.role !== "admin" && tool.status === "on_loan") {
      throw new Error(
        "Cannot remove a tool while it is on loan. Mark it returned first.",
      );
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
