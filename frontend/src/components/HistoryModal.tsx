import { ArrowRight, History, RotateCcw, X } from "lucide-react";
import { useEffect } from "react";
import type { HistoryEntry } from "../services/accountService";
import { LoadingState } from "./FeedbackStates";

const ACTION_BADGE: Record<string, string> = {
  create: "bg-[#2B010B] text-white",
  update: "bg-[#FFE7EA] text-[#540012]",
  activate: "bg-[#540012] text-white",
  deactivate: "bg-[#FFE7EA] text-[#8F001A]",
  delete: "bg-[#D4193C] text-white",
  undo: "bg-[#F5EFEA] text-[#5C464A]",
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
      className="crm-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-[#2B010B]/45 backdrop-blur-[3px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="crm-panel-enter flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-3xl border border-[#E5DDD8] bg-white shadow-[var(--shadow-glacier-lg)] sm:rounded-3xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5DDD8] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFE7EA] text-[#540012]">
              <History className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F001A]">
                Audit Trail
              </p>
              <h2
                id="history-modal-title"
                className="truncate text-base font-bold text-[#2B010B] sm:text-lg"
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Undo last edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#857074] hover:bg-[#FFE7EA] hover:text-[#2B010B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <LoadingState message="Loading change history..." />
          ) : error ? (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          ) : entries.length === 0 ? (
            <p className="rounded-xl border border-[#E5DDD8] bg-[#FAF8F5] px-4 py-6 text-center text-sm text-[#5C464A]">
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
                    className="rounded-2xl border border-[#E5DDD8] bg-[#FAF8F5]/75 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            ACTION_BADGE[entry.action] ??
                            "bg-[#F5EFEA] text-[#5C464A]"
                          }`}
                        >
                          {entry.action}
                        </span>
                        <span className="text-xs font-medium text-[#5C464A]">
                          by {entry.changed_by_name ?? "Admin"}
                        </span>
                      </div>
                      <span className="text-xs text-[#857074]">
                        {formatTimestamp(entry.changed_at)}
                      </span>
                    </div>

                    {diffs.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-[#E5DDD8] pt-2.5 text-xs">
                        {diffs.map((d) => (
                          <div
                            key={d.key}
                            className="flex flex-wrap items-center gap-1.5"
                          >
                            <span className="font-mono font-semibold text-[#5C464A]">
                              {d.key}:
                            </span>
                            {entry.old_values && (
                              <>
                                <span className="rounded bg-white px-1.5 py-0.5 text-[#5C464A]">
                                  {d.oldText}
                                </span>
                                <ArrowRight className="h-3 w-3 text-[#857074]" />
                              </>
                            )}
                            <span className="rounded bg-white px-1.5 py-0.5 font-medium text-[#2B010B]">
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
