import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildIdempotencyKey } from "../../../convex/lib/hmac";
import { sanitizePublicTools, toPublicTool } from "../../../convex/lib/rbac";

describe("Public board PII stripping", () => {
  it("exposes strictly { _id, name, category } only for available tools", () => {
    const rawTools = [
      {
        _id: "tool_1",
        ownerId: "user_secret_owner",
        name: "Cordless Hammer Drill",
        category: "power_tools" as const,
        condition: "like_new" as const,
        description: "Call 555-0199 at 123 Maple St for garage code",
        status: "available" as const,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        extraEmailLeak: "owner@example.com",
      },
      {
        _id: "tool_2",
        ownerId: "user_secret_owner",
        name: "Camping Stove",
        category: "camping" as const,
        condition: "good" as const,
        description: "Private note",
        status: "on_loan" as const,
      },
      {
        _id: "tool_3",
        ownerId: "user_secret_owner",
        name: "Retired Mower",
        category: "garden" as const,
        condition: "fair" as const,
        description: "Archived",
        status: "archived" as const,
      },
    ];

    const sanitized = sanitizePublicTools(rawTools);
    expect(sanitized).toHaveLength(1);
    expect(sanitized[0]).toEqual({
      _id: "tool_1",
      name: "Cordless Hammer Drill",
      category: "power_tools",
    });
    expect(Object.keys(sanitized[0]!).sort()).toEqual([
      "_id",
      "category",
      "name",
    ]);

    expect(toPublicTool(rawTools[1]!)).toBeNull();
    expect(toPublicTool(rawTools[2]!)).toBeNull();
  });
});

describe("Idempotency keys & n8n workflow export hygiene", () => {
  it("builds deterministic, collision-resistant idempotency keys", () => {
    const k1 = buildIdempotencyKey("overdue_reminder", "loan_abc", "2026-12-18");
    const k2 = buildIdempotencyKey("overdue_reminder", "loan_abc", "2026-12-18");
    const k3 = buildIdempotencyKey("overdue_reminder", "loan_abc", "2026-12-19");
    const k4 = buildIdempotencyKey(
      "request_notification",
      "loan_abc",
      "2026-12-18",
    );

    expect(k1).toBe("overdue_reminder:loan_abc:2026-12-18");
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1).not.toBe(k4);
  });

  it("exports valid n8n workflow JSONs with zero hardcoded secrets", () => {
    const workflowFiles = [
      "request-notification.json",
      "overdue-reminders.json",
      "error-handler.json",
    ];

    for (const filename of workflowFiles) {
      const fullPath = path.resolve(
        process.cwd(),
        "n8n",
        "workflows",
        filename,
      );
      const raw = readFileSync(fullPath, "utf8");
      const parsed = JSON.parse(raw) as {
        name?: string;
        nodes?: Array<{ name: string; type: string }>;
        connections?: Record<string, unknown>;
      };

      expect(typeof parsed.name).toBe("string");
      expect(Array.isArray(parsed.nodes)).toBe(true);
      expect(parsed.nodes!.length).toBeGreaterThanOrEqual(2);
      expect(parsed.connections).toBeTypeOf("object");

      expect(raw).not.toMatch(/\bsk_(test|live)_[A-Za-z0-9]+/);
      expect(raw).not.toMatch(/\bpk_(test|live)_[A-Za-z0-9]+/);
      expect(raw).not.toMatch(/\bwhsec_[A-Za-z0-9]+/);
      expect(raw).not.toMatch(/[0-9a-f]{64}/i);
    }

    const requestWf = readFileSync(
      path.resolve(process.cwd(), "n8n/workflows/request-notification.json"),
      "utf8",
    );
    const overdueWf = readFileSync(
      path.resolve(process.cwd(), "n8n/workflows/overdue-reminders.json"),
      "utf8",
    );
    expect(requestWf).toContain("LENDLOOP_WEBHOOK_SECRET");
    expect(overdueWf).toContain("LENDLOOP_WEBHOOK_SECRET");
    expect(overdueWf).toContain("CONVEX_SITE_URL");
  });
});
