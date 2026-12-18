"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  Award,
  Check,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AdminPanel } from "@/components/dashboard/admin-panel";
import { AutomationBadge } from "@/components/dashboard/automation-badge";
import {
  BorrowModal,
  type BorrowModalTool,
} from "@/components/dashboard/borrow-modal";
import {
  ToolFormModal,
  type EditableTool,
} from "@/components/dashboard/tool-form-modal";
import { useBackendConfig } from "@/components/providers";
import {
  CATEGORY_META,
  CATEGORY_OPTIONS,
  CONDITION_LABELS,
  LOAN_STATUS_META,
  TOOL_STATUS_META,
  type ToolCategory,
} from "@/lib/categories";
import { api } from "../../../convex/_generated/api";

type DashboardTab =
  | "browse"
  | "listings"
  | "requests"
  | "incoming"
  | "admin";

function AuthenticatedDashboard() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const { isSignedIn } = useAuth();
  const currentUser = useQuery(
    api.users.currentUser,
    isAuthenticated ? {} : "skip",
  );

  const [activeTab, setActiveTab] = useState<DashboardTab>("browse");
  const [selectedCategory, setSelectedCategory] = useState<
    ToolCategory | "all"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [borrowTarget, setBorrowTarget] = useState<BorrowModalTool | null>(
    null,
  );
  const [toolFormOpen, setToolFormOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<EditableTool | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const canQueryUserData = isAuthenticated && currentUser !== null && currentUser !== undefined;

  const catalog = useQuery(
    api.tools.listCatalog,
    canQueryUserData
      ? {
          category:
            selectedCategory === "all" ? undefined : selectedCategory,
          search: searchQuery.trim() || undefined,
        }
      : "skip",
  );
  const myListings = useQuery(
    api.loans.myListings,
    canQueryUserData ? {} : "skip",
  );
  const myRequests = useQuery(
    api.loans.myRequests,
    canQueryUserData ? {} : "skip",
  );
  const incomingRequests = useQuery(
    api.loans.incomingRequests,
    canQueryUserData ? {} : "skip",
  );

  const removeTool = useMutation(api.tools.remove);
  const respondToLoan = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);

  if (authLoading || (isSignedIn && currentUser === undefined)) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-2xl font-bold text-slate-950">
          Sign in to access LendLoop
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Borrow what you need. Lend what you don&apos;t.
        </p>
        <div className="mt-6">
          <SignInButton mode="modal" forceRedirectUrl="/dashboard">
            <button
              type="button"
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              Sign in to lend or borrow
            </button>
          </SignInButton>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
        <p className="text-sm text-slate-600">
          Initializing your LendLoop neighbor profile...
        </p>
      </div>
    );
  }

  const isAdmin = currentUser.role === "admin";
  const pendingIncomingCount =
    incomingRequests?.filter((req) => req.status === "pending").length ?? 0;

  async function runBusyAction(key: string, fn: () => Promise<unknown>, successText: string) {
    setActionError(null);
    setBannerMessage(null);
    setBusyKey(key);
    try {
      await fn();
      setBannerMessage(successText);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not complete action.",
      );
    } finally {
      setBusyKey(null);
    }
  }

  const tabs: Array<{ id: DashboardTab; label: string; badge?: number }> = [
    { id: "browse", label: "Browse Tools" },
    { id: "listings", label: "My Listings" },
    { id: "requests", label: "My Requests" },
    {
      id: "incoming",
      label: "Incoming Requests",
      badge: pendingIncomingCount > 0 ? pendingIncomingCount : undefined,
    },
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white">
                <Wrench className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold tracking-tight">LendLoop</span>
            </Link>

            <span className="hidden text-sm text-slate-400 sm:inline">/</span>
            <span className="hidden text-sm font-medium text-slate-700 sm:inline">
              {currentUser.name}
            </span>

            {currentUser.trustedLender && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                <Award className="h-3 w-3" aria-hidden="true" />
                Trusted Lender
              </span>
            )}
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                <Shield className="h-3 w-3" aria-hidden="true" />
                Admin
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingTool(null);
                setToolFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              List a Tool
            </button>
            <UserButton />
          </div>
        </div>

        <nav
          aria-label="Dashboard sections"
          className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 sm:px-6"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                  active
                    ? "border-emerald-700 text-emerald-800"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
                {tab.badge !== undefined && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {bannerMessage && (
          <div
            role="status"
            className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              aria-label="Dismiss notification"
              className="rounded p-1 hover:bg-emerald-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-rose-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeTab === "browse" && (
          <section className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    selectedCategory === "all"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  All Categories
                </button>
                {CATEGORY_OPTIONS.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setSelectedCategory(cat.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selectedCategory === cat.value
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <label htmlFor="tool-search-input" className="sr-only">
                  Search tools
                </label>
                <Search
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="tool-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search tools..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>

            {catalog === undefined ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
            ) : catalog.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                No tools match this filter. Try clearing the search or list your
                own tool!
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {catalog.map((tool) => {
                  const categoryMeta = CATEGORY_META[tool.category];
                  const statusMeta = TOOL_STATUS_META[tool.status];
                  return (
                    <article
                      key={tool._id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${categoryMeta.badgeClass}`}
                          >
                            {categoryMeta.label}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <h2 className="mt-3 text-base font-semibold text-slate-950">
                          {tool.name}
                        </h2>
                        <p className="mt-1 line-clamp-3 text-sm text-slate-600">
                          {tool.description}
                        </p>
                      </div>

                      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                          <span>
                            {tool.ownerName} ·{" "}
                            {CONDITION_LABELS[tool.condition]}
                          </span>
                          {tool.trustedLender && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                              <Award className="h-3 w-3" aria-hidden="true" />
                              Trusted Lender
                            </span>
                          )}
                        </div>

                        {tool.isOwnTool ? (
                          <span className="block rounded-lg bg-slate-100 px-3 py-2 text-center text-xs font-medium text-slate-600">
                            Your listing
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={tool.status !== "available"}
                            onClick={() =>
                              setBorrowTarget({
                                _id: tool._id,
                                name: tool.name,
                                ownerName: tool.ownerName,
                              })
                            }
                            className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                          >
                            {tool.status === "available"
                              ? "Request Borrow"
                              : "Currently On Loan"}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === "listings" && (
          <section className="space-y-4">
            {myListings === undefined ? (
              <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ) : myListings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-800">
                  You haven&apos;t listed any tools yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTool(null);
                    setToolFormOpen(true);
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  List your first tool
                </button>
              </div>
            ) : (
              myListings.map((tool) => {
                const cat = CATEGORY_META[tool.category];
                const status = TOOL_STATUS_META[tool.status];
                return (
                  <div
                    key={tool._id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-950">
                          {tool.name}
                        </h2>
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
                        {tool.pendingRequestCount > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                            {tool.pendingRequestCount} pending request
                            {tool.pendingRequestCount === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600">
                        {tool.description}
                      </p>
                      {tool.activeLoan && (
                        <p className="text-xs text-slate-600">
                          Borrowed by {tool.activeLoan.borrowerName} (
                          {tool.activeLoan.startDate} to{" "}
                          {tool.activeLoan.endDate})
                        </p>
                      )}
                      <AutomationBadge
                        latestAutomation={tool.latestAutomation}
                        reminderCount={tool.activeLoan?.reminderCount}
                        lastReminderSentAt={tool.activeLoan?.lastReminderSentAt}
                      />
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTool({
                            _id: tool._id,
                            name: tool.name,
                            category: tool.category,
                            condition: tool.condition,
                            description: tool.description,
                          });
                          setToolFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={
                          busyKey === tool._id || tool.status === "on_loan"
                        }
                        onClick={() =>
                          runBusyAction(
                            tool._id,
                            () => removeTool({ toolId: tool._id }),
                            `Removed "${tool.name}" from LendLoop.`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {activeTab === "requests" && (
          <section className="space-y-4">
            {myRequests === undefined ? (
              <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ) : myRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                You haven&apos;t requested any tools yet.
              </div>
            ) : (
              myRequests.map((req) => {
                const statusMeta = LOAN_STATUS_META[req.status];
                return (
                  <div
                    key={req._id}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-950">
                          {req.toolName}
                        </h2>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <span className="text-xs text-slate-600">
                        {req.startDate} to {req.endDate}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600">
                      Lender: {req.ownerName}
                      {req.ownerTrustedLender ? " · Trusted Lender" : ""}
                    </p>
                    {req.note && (
                      <p className="mt-2 text-sm text-slate-700">
                        Note: {req.note}
                      </p>
                    )}

                    <div className="mt-3">
                      <AutomationBadge
                        latestAutomation={req.latestAutomation}
                        reminderCount={req.reminderCount}
                        lastReminderSentAt={req.lastReminderSentAt}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {activeTab === "incoming" && (
          <section className="space-y-4">
            {incomingRequests === undefined ? (
              <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ) : incomingRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
                No incoming borrow requests yet.
              </div>
            ) : (
              incomingRequests.map((req) => {
                const statusMeta = LOAN_STATUS_META[req.status];
                return (
                  <div
                    key={req._id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-950">
                          {req.toolName}
                        </h2>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Requested by {req.borrowerName} · {req.startDate} to{" "}
                        {req.endDate}
                      </p>
                      {req.note && (
                        <p className="text-sm text-slate-700">
                          Note: {req.note}
                        </p>
                      )}
                      <AutomationBadge
                        latestAutomation={req.latestAutomation}
                        reminderCount={req.reminderCount}
                        lastReminderSentAt={req.lastReminderSentAt}
                      />
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {req.status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={busyKey === `${req._id}:approve`}
                            onClick={() =>
                              runBusyAction(
                                `${req._id}:approve`,
                                () =>
                                  respondToLoan({
                                    loanRequestId: req._id,
                                    decision: "approve",
                                  }),
                                `Approved borrow request for "${req.toolName}".`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `${req._id}:decline`}
                            onClick={() =>
                              runBusyAction(
                                `${req._id}:decline`,
                                () =>
                                  respondToLoan({
                                    loanRequestId: req._id,
                                    decision: "decline",
                                  }),
                                `Declined borrow request for "${req.toolName}".`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Decline
                          </button>
                        </>
                      )}

                      {req.status === "approved" && (
                        <button
                          type="button"
                          disabled={busyKey === `${req._id}:return`}
                          onClick={() =>
                            runBusyAction(
                              `${req._id}:return`,
                              () => markReturned({ loanRequestId: req._id }),
                              `Marked "${req.toolName}" returned and available again.`,
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                        >
                          Mark Returned
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {activeTab === "admin" && isAdmin && <AdminPanel />}
      </main>

      {borrowTarget && (
        <BorrowModal
          tool={borrowTarget}
          onClose={() => setBorrowTarget(null)}
          onSubmitted={() => {
            const targetName = borrowTarget.name;
            setBorrowTarget(null);
            setBannerMessage(`Borrow request sent for "${targetName}".`);
            setActiveTab("requests");
          }}
        />
      )}

      {toolFormOpen && (
        <ToolFormModal
          editingTool={editingTool}
          onClose={() => {
            setToolFormOpen(false);
            setEditingTool(null);
          }}
          onSaved={() => {
            const wasEdit = Boolean(editingTool);
            setToolFormOpen(false);
            setEditingTool(null);
            setBannerMessage(
              wasEdit ? "Tool listing updated." : "Tool listed on LendLoop!",
            );
            setActiveTab("listings");
          }}
        />
      )}
    </div>
  );
}

export function DashboardClient() {
  const { isConfigured } = useBackendConfig();

  if (!isConfigured) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <h1 className="text-lg font-bold">
            LendLoop Backend Setup Required
          </h1>
          <p className="mt-2 text-amber-900">
            Configure Clerk and Convex keys in <code>.env.local</code> before
            opening the authenticated dashboard.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block font-medium text-emerald-800 underline"
          >
            ← Back to Public Board
          </Link>
        </div>
      </main>
    );
  }

  return <AuthenticatedDashboard />;
}
