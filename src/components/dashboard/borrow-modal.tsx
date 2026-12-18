"use client";

import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { todayIsoDate } from "@/lib/categories";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export interface BorrowModalTool {
  _id: Id<"tools">;
  name: string;
  ownerName: string;
}

export function BorrowModal({
  tool,
  onClose,
  onSubmitted,
}: {
  tool: BorrowModalTool;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const requestBorrow = useMutation(api.loans.requestBorrow);
  const today = todayIsoDate();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!startDate || !endDate) {
      setError("Both start date and return date are required.");
      return;
    }
    if (startDate > endDate) {
      setError("Return date must be on or after start date.");
      return;
    }

    setSubmitting(true);
    try {
      await requestBorrow({
        toolId: tool._id,
        startDate,
        endDate,
        note: note.trim() || undefined,
      });
      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit borrow request.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="borrow-modal-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="borrow-modal-title"
              className="text-lg font-semibold text-slate-950"
            >
              Request to Borrow
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {tool.name} · Listed by {tool.ownerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close borrow dialog"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="borrow-start-date"
                className="block text-sm font-medium text-slate-800"
              >
                Start date
              </label>
              <input
                id="borrow-start-date"
                type="date"
                required
                min={today}
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="borrow-end-date"
                className="block text-sm font-medium text-slate-800"
              >
                Return date
              </label>
              <input
                id="borrow-end-date"
                type="date"
                required
                min={startDate || today}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="borrow-note"
              className="block text-sm font-medium text-slate-800"
            >
              Pickup note (optional)
            </label>
            <textarea
              id="borrow-note"
              rows={3}
              maxLength={400}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g., Hoping to pick up Saturday morning and return Sunday evening."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Send Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
