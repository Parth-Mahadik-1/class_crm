import { ArrowRight, History, RotateCcw, X } from "lucide-react";
import { useEffect } from "react";
import type { HistoryEntry } from "../services/accountService";
import { LoadingState } from "./FeedbackStates";

const ACTION_BADGE: Record<string, string> = {
  create: "bg-emerald-100 text-emerald-700",
  update: "bg-indigo-100 text-indigo-700",
  activate: "bg-emerald-100 text-emerald-700",
  deactivate: "bg-rose-100 text-rose-700",
  delete: "bg-rose-100 text-rose-700",
  undo: "bg-amber-100 text-amber-800",
};

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

function formatDiffPairs(
  oldVals: Record<string, unknown> | null,
  newVals: Record<string, unknown> | null
) {
  const keys = Array.from(
    new Set([...Object.keys(oldVals ?? {}), ...Object.keys(newVals ?? {})])
  );
  return keys
    .filter((k) => {
      if (!oldVals || !newVals) return true;
      return String(oldVals[k] ?? "") !== String(newVals[k] ?? "");
    })
    .map((key) => ({
      key,
      oldText:
        oldVals && oldVals[key] !== null && oldVals[key] !== undefined
          ? String(oldVals[key])
          : "—",
      newText:
        newVals && newVals[key] !== null && newVals[key] !== undefined
          ? String(newVals[key])
          : "—",
    }));
}

interface HistoryModalProps {
  open: boolean;
  title: string;
  entries: HistoryEntry[];
  loading: boolean;
  error?: string | null;
  canUndo?: boolean;
  onRequestUndo?: () => void;
  onClose: () => void;
}

export function HistoryModal({
  open,
  title,
  entries,
  loading,
  error,
  canUndo = false,
  onRequestUndo,
  onClose,
}: HistoryModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const latest = entries[0];
  const undoAllowed =
    canUndo && latest && latest.action !== "create" && latest.action !== "delete";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <History className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Audit Trail
              </p>
              <h2
                id="history-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                {title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {undoAllowed && onRequestUndo && (
              <button
                type="button"
                onClick={onRequestUndo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Undo last edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <LoadingState message="Loading change history..." />
          ) : error ? (
            <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : entries.length === 0 ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              No change history recorded for this item yet.
            </p>
          ) : (
            <ol className="space-y-4">
              {entries.map((entry) => {
                const diffs = formatDiffPairs(
                  entry.old_values,
                  entry.new_values
                );
                return (
                  <li
                    key={entry.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            ACTION_BADGE[entry.action] ??
                            "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {entry.action}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          by {entry.changed_by_name ?? "Admin"}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {formatTimestamp(entry.changed_at)}
                      </span>
                    </div>

                    {diffs.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-2.5 text-xs">
                        {diffs.map((d) => (
                          <div
                            key={d.key}
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            <span className="font-mono font-semibold text-slate-600">
                              {d.key}:
                            </span>
                            {entry.old_values && (
                              <>
                                <span className="rounded bg-white px-1.5 py-0.5 text-slate-600">
                                  {d.oldText}
                                </span>
                                <ArrowRight className="h-3 w-3 text-slate-400" />
                              </>
                            )}
                            <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-900">
                              {d.newText}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
