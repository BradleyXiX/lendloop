import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { getOptionalUser } from "./lib/auth";
import { userRole } from "./schema";

function isSeedAdminEmail(email: string): boolean {
  const raw = process.env.LENDLOOP_ADMIN_EMAILS;
  if (!raw || !email) {
    return false;
  }
  const normalized = email.trim().toLowerCase();
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export const upsertCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized: authentication required.");
    }

    const clerkId = identity.subject;
    const email = (identity.email ?? "").trim();
    const fallbackName = email.split("@")[0] || "Neighbor";
    const name =
      (identity.name ?? identity.nickname ?? fallbackName).trim() || "Neighbor";

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
      .unique();

    if (existing) {
      if (existing.name !== name || existing.email !== email) {
        await ctx.db.patch(existing._id, { name, email });
      }
      return existing._id;
    }

    return await ctx.db.insert("users", {
      clerkId,
      name,
      email,
      role: isSeedAdminEmail(email) ? "admin" : "user",
      trustedLender: false,
      createdAt: Date.now(),
    });
  },
});

export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await getOptionalUser(ctx);
    if (!user) {
      return null;
    }

    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
      createdAt: user.createdAt,
    };
  },
});

export const promoteToAdmin = internalMutation({
  args: {
    email: v.string(),
    role: v.optional(userRole),
  },
  handler: async (ctx, args) => {
    const targetEmail = args.email.trim().toLowerCase();
    if (!targetEmail) {
      throw new Error("Email is required.");
    }

    const users = await ctx.db.query("users").collect();
    const match = users.find(
      (user) => user.email.trim().toLowerCase() === targetEmail,
    );

    if (!match) {
      throw new Error(`No user found with email "${args.email}".`);
    }

    const nextRole = args.role ?? "admin";
    await ctx.db.patch(match._id, { role: nextRole });
    return {
      userId: match._id,
      email: match.email,
      role: nextRole,
    };
  },
});
