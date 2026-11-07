import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import type { UseQueryResult } from "@tanstack/react-query";
import type { Tone } from "../format.ts";

// ------------------------------------------------------------------ dialog

export function Dialog({ open, title, onClose, children, footer }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title">
      {open && (
        <>
          <div className="dialog-head">
            <h2 id="dialog-title">{title}</h2>
            <button type="button" className="small" onClick={onClose} aria-label="Tutup dialog">Tutup</button>
          </div>
          {children}
          <div className="dialog-foot">{footer}</div>
        </>
      )}
    </dialog>
  );
}

// ------------------------------------------------------------------ state

export function QueryGate<T>({ query, children, emptyTitle, emptyText, isEmpty }: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
  emptyTitle?: string;
  emptyText?: ReactNode;
  isEmpty?: (data: T) => boolean;
}) {
  if (query.isPending)
    return (
      <div className="panel-body" aria-busy="true" aria-live="polite">
        <span className="visually-hidden">Memuat data…</span>
        <div className="skeleton" style={{ width: "60%" }} />
        <div className="skeleton" style={{ width: "85%" }} />
        <div className="skeleton" style={{ width: "40%" }} />
      </div>
    );
  if (query.isError)
    return (
      <div className="state error" role="alert">
        <strong>Data tidak bisa dimuat.</strong>
        {query.error.message}
        <div style={{ marginTop: 12 }}>
          <button type="button" onClick={() => query.refetch()}>Coba muat ulang</button>
        </div>
      </div>
    );
  if (isEmpty?.(query.data))
    return (
      <div className="state">
        <strong>{emptyTitle ?? "Belum ada data."}</strong>
        {emptyText}
      </div>
    );
  return <>{children(query.data)}</>;
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;
  return <div className="alert" role="alert">{error.message}</div>;
}

/** Tautan unduh file Excel; parameter kosong tidak ikut dikirim. Tautan biasa supaya login browser ikut terkirim. */
export function EksporLink({ jenis, params, label = "Ekspor Excel" }: {
  jenis: "lengkap" | "obat" | "masuk" | "keluar" | "so";
  params?: Record<string, string | undefined>;
  label?: string;
}) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) s.set(k, v);
  const q = s.toString();
  return <a className="btn" href={`/api/ekspor/${jenis}${q ? `?${q}` : ""}`} download>{label}</a>;
}

export function Status({ label, kelas }: { label: string; kelas: string }) {
  return <span className={`status ${kelas}`}>{label}</span>;
}

// ------------------------------------------------------------------ table

export function DataTable<T>({ data, columns, filter, tone, emptyText, pageSize = 25, initialSort }: {
  data: T[];
  columns: ColumnDef<T, any>[];
  filter?: string;
  tone?: (row: T) => Tone;
  emptyText?: string;
  pageSize?: number;
  initialSort?: SortingState;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSort ?? []);
  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter: filter ?? "" },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
    autoResetPageIndex: true,
  });
  const rows = table.getRowModel().rows;
  const total = table.getFilteredRowModel().rows.length;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const meta = h.column.columnDef.meta as { num?: boolean } | undefined;
                  const sorted = h.column.getIsSorted();
                  return (
                    <th key={h.id} className={meta?.num ? "num" : undefined}
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}>
                      {h.column.getCanSort() ? (
                        <button type="button" className="sort" onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          <span aria-hidden="true">{sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : ""}</span>
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} data-tone={tone?.(r.original)}>
                {r.getVisibleCells().map((c) => {
                  const meta = c.column.columnDef.meta as { num?: boolean; actions?: boolean } | undefined;
                  return (
                    <td key={c.id} className={meta?.actions ? "actions" : meta?.num ? "num" : undefined}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total === 0 && <div className="state">{emptyText ?? "Tidak ada data yang cocok."}</div>}
      {table.getPageCount() > 1 && (
        <div className="pager">
          <span className="muted">
            {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1}–
            {Math.min(total, (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize)} dari {total}
          </span>
          <button type="button" className="small" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
            Sebelumnya
          </button>
          <button type="button" className="small" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
            Berikutnya
          </button>
        </div>
      )}
    </>
  );
}
