"use client";

import { useMutation, useQuery } from "convex/react";
import { Award, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { AutomationBadge } from "@/components/dashboard/automation-badge";
import {
  CATEGORY_META,
  LOAN_STATUS_META,
  TOOL_STATUS_META,
} from "@/lib/categories";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export function AdminPanel() {
  const allLoans = useQuery(api.admin.listAllLoans);
  const allTools = useQuery(api.admin.listAllTools);
  const allUsers = useQuery(api.admin.listAllUsers);

  const removeAnyTool = useMutation(api.admin.removeAnyTool);
  const toggleTrustedLender = useMutation(api.admin.toggleTrustedLender);
  const markReturned = useMutation(api.loans.markReturned);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAction(id: string, fn: () => Promise<unknown>) {
    setError(null);
    setBusyId(id);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <ShieldAlert
          className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-sm font-semibold text-slate-950">
            Admin Moderation &amp; Loan Oversight
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Server-enforced RBAC: all actions below are verified against{" "}
            <code>role === &quot;admin&quot;</code> inside Convex mutations.
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}

      <section aria-labelledby="admin-loans-heading" className="space-y-3">
        <h3
          id="admin-loans-heading"
          className="text-base font-semibold text-slate-900"
        >
          All Loan Requests ({allLoans?.length ?? "—"})
        </h3>

        {allLoans === undefined ? (
          <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : allLoans.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
            No loan requests recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {allLoans.map((loan) => {
              const statusMeta = LOAN_STATUS_META[loan.status];
              return (
                <div
                  key={loan._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {loan.toolName}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      {loan.isOverdue && (
                        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
                          Overdue
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      Owner: {loan.ownerName} · Borrower: {loan.borrowerName} ·{" "}
                      {loan.startDate} to {loan.endDate}
                    </p>
                    <div className="pt-1">
                      <AutomationBadge
                        latestAutomation={loan.latestAutomation}
                        reminderCount={loan.reminderCount}
                        lastReminderSentAt={loan.lastReminderSentAt}
                      />
                    </div>
                  </div>

                  {loan.status === "approved" && (
                    <button
                      type="button"
                      disabled={busyId === loan._id}
                      onClick={() =>
                        runAction(loan._id, () =>
                          markReturned({ loanRequestId: loan._id }),
                        )
                      }
                      className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                    >
                      {busyId === loan._id ? "Updating..." : "Mark Returned"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="admin-tools-heading" className="space-y-3">
        <h3
          id="admin-tools-heading"
          className="text-base font-semibold text-slate-900"
        >
          All Active Tool Listings ({allTools?.length ?? "—"})
        </h3>

        {allTools === undefined ? (
          <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : allTools.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
            No active tools listed.
          </p>
        ) : (
          <div className="space-y-2.5">
            {allTools.map((tool) => {
              const cat = CATEGORY_META[tool.category];
              const status = TOOL_STATUS_META[tool.status];
              return (
                <div
                  key={tool._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {tool.name}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-medium ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-medium ${status.badgeClass}`}
                      >
                        {status.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Owner: {tool.ownerName}
                      {tool.ownerTrustedLender ? " · Trusted Lender" : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === tool._id}
                    onClick={() =>
                      runAction(tool._id, () =>
                        removeAnyTool({ toolId: tool._id }),
                      )
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {busyId === tool._id ? "Removing..." : "Remove Listing"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="admin-users-heading" className="space-y-3">
        <h3
          id="admin-users-heading"
          className="text-base font-semibold text-slate-900"
        >
          Members &amp; Trusted Lenders ({allUsers?.length ?? "—"})
        </h3>

        {allUsers === undefined ? (
          <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ) : (
          <div className="space-y-2.5">
            {allUsers.map((member) => (
              <div
                key={member._id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {member.name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {member.role}
                    </span>
                    {member.trustedLender && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        <Award className="h-3 w-3" aria-hidden="true" />
                        Trusted Lender
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {member.email || "No email on profile"}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyId === member._id}
                  onClick={() =>
                    runAction(member._id, () =>
                      toggleTrustedLender({
                        userId: member._id as Id<"users">,
                      }),
                    )
                  }
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  {busyId === member._id
                    ? "Updating..."
                    : member.trustedLender
                      ? "Revoke Trusted"
                      : "Mark Trusted Lender"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
