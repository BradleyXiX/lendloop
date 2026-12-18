"use client";

import { useMutation } from "convex/react";
import { X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  CATEGORY_OPTIONS,
  CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@/lib/categories";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export interface EditableTool {
  _id: Id<"tools">;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
}

export function ToolFormModal({
  editingTool,
  onClose,
  onSaved,
}: {
  editingTool: EditableTool | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);

  const [name, setName] = useState(editingTool?.name ?? "");
  const [category, setCategory] = useState<ToolCategory>(
    editingTool?.category ?? "power_tools",
  );
  const [condition, setCondition] = useState<ToolCondition>(
    editingTool?.condition ?? "good",
  );
  const [description, setDescription] = useState(
    editingTool?.description ?? "",
  );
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

    if (!name.trim() || !description.trim()) {
      setError("Name and description are required.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingTool) {
        await updateTool({
          toolId: editingTool._id,
          name: name.trim(),
          category,
          condition,
          description: description.trim(),
        });
      } else {
        await createTool({
          name: name.trim(),
          category,
          condition,
          description: description.trim(),
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save tool.");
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
        aria-labelledby="tool-form-modal-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="tool-form-modal-title"
            className="text-lg font-semibold text-slate-950"
          >
            {editingTool ? "Edit Tool Listing" : "List a Tool"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool form dialog"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="tool-name-input"
              className="block text-sm font-medium text-slate-800"
            >
              Tool name
            </label>
            <input
              id="tool-name-input"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., DeWalt 20V Cordless Drill"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tool-category-select"
                className="block text-sm font-medium text-slate-800"
              >
                Category
              </label>
              <select
                id="tool-category-select"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as ToolCategory)
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tool-condition-select"
                className="block text-sm font-medium text-slate-800"
              >
                Condition
              </label>
              <select
                id="tool-condition-select"
                value={condition}
                onChange={(event) =>
                  setCondition(event.target.value as ToolCondition)
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
              >
                {(
                  Object.entries(CONDITION_LABELS) as Array<
                    [ToolCondition, string]
                  >
                ).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="tool-description-input"
              className="block text-sm font-medium text-slate-800"
            >
              Description &amp; usage notes
            </label>
            <textarea
              id="tool-description-input"
              rows={3}
              required
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Include included bits/accessories, battery state, or pickup instructions."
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
              {submitting
                ? "Saving..."
                : editingTool
                  ? "Save Changes"
                  : "Publish Tool"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
