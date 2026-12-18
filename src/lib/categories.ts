export type ToolCategory =
  | "power_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "other";

export type ToolCondition = "like_new" | "good" | "fair";
export type ToolStatus = "available" | "on_loan" | "archived";
export type LoanStatus = "pending" | "approved" | "declined" | "returned";

export const CATEGORY_OPTIONS: Array<{
  value: ToolCategory;
  label: string;
  badgeClass: string;
}> = [
  {
    value: "power_tools",
    label: "Power Tools",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    value: "garden",
    label: "Garden",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  {
    value: "kitchen",
    label: "Kitchen",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
  {
    value: "camping",
    label: "Camping",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  {
    value: "other",
    label: "Other",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
];

export const CATEGORY_META: Record<
  ToolCategory,
  { label: string; badgeClass: string }
> = Object.fromEntries(
  CATEGORY_OPTIONS.map((item) => [
    item.value,
    { label: item.label, badgeClass: item.badgeClass },
  ]),
) as Record<ToolCategory, { label: string; badgeClass: string }>;

export const CONDITION_LABELS: Record<ToolCondition, string> = {
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

export const TOOL_STATUS_META: Record<
  ToolStatus,
  { label: string; badgeClass: string }
> = {
  available: {
    label: "Available",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  on_loan: {
    label: "On Loan",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  archived: {
    label: "Archived",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export const LOAN_STATUS_META: Record<
  LoanStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Pending",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  approved: {
    label: "Approved",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  declined: {
    label: "Declined",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
  returned: {
    label: "Returned",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
};

export function formatRelativeTime(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffSeconds = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSeconds < 60) {
    return "just now";
  }
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
