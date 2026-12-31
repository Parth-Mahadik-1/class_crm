import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, TableSkeleton } from "./FeedbackStates";

export interface TableColumn<T> {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => ReactNode;
}

export interface TablePagination {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

interface DataTableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  loading?: boolean;
  loadingMessage?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  pagination?: TablePagination;
  renderMobileCard?: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  loading = false,
  loadingMessage = "Loading records...",
  emptyTitle = "No records found",
  emptyDescription = "Nothing to show yet.",
  emptyAction,
  pagination,
  renderMobileCard,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <TableSkeleton
        rows={6}
        cols={Math.min(columns.length, 5)}
        label={loadingMessage}
      />
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  const paginationBar =
    pagination && pagination.totalPages > 1 ? (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DDD8] bg-[#FAF8F5]/90 px-4 py-3 text-xs text-[#5C464A]">
        <span className="tabular-nums">
          Page <strong className="text-[#2B010B]">{pagination.page}</strong> of{" "}
          <strong className="text-[#2B010B]">{pagination.totalPages}</strong> (
          {pagination.totalItems} total)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => pagination.onPageChange(pagination.page - 1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-[#E5DDD8] bg-white px-3.5 py-2 font-medium text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#540012] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => pagination.onPageChange(pagination.page + 1)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-[#E5DDD8] bg-white px-3.5 py-2 font-medium text-[#2B010B] hover:border-[#FF6B7A] hover:bg-[#FFE7EA] hover:text-[#540012] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      {renderMobileCard && (
        <div className="space-y-3 md:hidden">
          {data.map((row) => (
            <div
              key={keyExtractor(row)}
              className="crm-surface rounded-2xl border border-[#E5DDD8] bg-white p-4"
            >
              {renderMobileCard(row)}
            </div>
          ))}
          {paginationBar && (
            <div className="crm-surface overflow-hidden rounded-2xl border border-[#E5DDD8]">
              {paginationBar}
            </div>
          )}
        </div>
      )}

      <div
        className={`${
          renderMobileCard ? "hidden md:block" : "block"
        } crm-surface overflow-hidden rounded-2xl border border-[#E5DDD8]`}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E5DDD8] text-left text-sm">
            <thead className="bg-[#FAF8F5]">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`whitespace-nowrap px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-[#540012] ${
                      col.className ?? ""
                    }`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DDD8]/75 bg-white">
              {data.map((row) => (
                <tr key={keyExtractor(row)} className="crm-row-hover">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3.5 text-[#2B010B] ${
                        col.className ?? ""
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {paginationBar}
      </div>
    </>
  );
}
