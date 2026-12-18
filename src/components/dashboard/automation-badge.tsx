import { Bell, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { formatRelativeTime } from "@/lib/categories";

export interface LatestAutomationInfo {
  eventType: "request_notification" | "overdue_reminder" | "workflow_error";
  status: "sent" | "failed" | "skipped";
  summary: string;
  createdAt: number;
}

export function AutomationBadge({
  latestAutomation,
  reminderCount,
  lastReminderSentAt,
}: {
  latestAutomation: LatestAutomationInfo | null;
  reminderCount?: number;
  lastReminderSentAt?: number | null;
}) {
  if (lastReminderSentAt && (reminderCount ?? 0) > 0) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800"
        title={latestAutomation?.summary ?? "Overdue reminder dispatched"}
      >
        <Bell className="h-3 w-3" aria-hidden="true" />
        Reminder sent {formatRelativeTime(lastReminderSentAt)}
      </span>
    );
  }

  if (!latestAutomation) {
    return null;
  }

  if (latestAutomation.status === "failed") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-800"
        title={latestAutomation.summary}
      >
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Automation failed {formatRelativeTime(latestAutomation.createdAt)}
      </span>
    );
  }

  if (latestAutomation.status === "skipped") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
        title={latestAutomation.summary}
      >
        <Clock className="h-3 w-3" aria-hidden="true" />
        Webhook skipped (dev)
      </span>
    );
  }

  const prefix =
    latestAutomation.eventType === "overdue_reminder"
      ? "Reminder sent"
      : "Notification sent";

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
      title={latestAutomation.summary}
    >
      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      {prefix} {formatRelativeTime(latestAutomation.createdAt)}
    </span>
  );
}
