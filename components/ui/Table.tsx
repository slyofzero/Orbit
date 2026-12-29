"use client";
import { useMemo, useState, type ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  /** Give a sort value to make the column sortable (click the header). */
  sortValue?: (row: T) => number | string;
  /** Highlight the whole column with the animated gradient. */
  special?: boolean;
};

/** A data table. Each row is a strip of its own; under 560px every row becomes a card, with each value's
 *  column name before it, and the headers that sort stay on top as buttons. Keep `rows` to one page (≤ a few hundred).
 *  `specialRow` highlights the rows it returns true for (e.g. your best topic). `rowHref` makes a row open that
 *  address in a new tab when clicked (or Enter on the focused row); clicks on a button or link inside it don't.
 *  `groupBy` draws a heavier line wherever the group changes from one row to the next (e.g. tasks of one day).
 *  `onRowClick` runs instead when the row has no `rowHref` (e.g. opens a dialog about it).
 *  `rowTone` tints a whole row green or red (e.g. done / missed), the same colours as the Topics progress rows. */
export function Table<T>({
  columns,
  rows,
  rowKey,
  empty = "Nothing here yet.",
  caption,
  specialRow,
  rowHref,
  groupBy,
  rowTone,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  empty?: ReactNode;
  caption?: string;
  specialRow?: (row: T) => boolean;
  rowHref?: (row: T) => string | null;
  groupBy?: (row: T) => string | number;
  rowTone?: (row: T) => "green" | "red" | null;
  onRowClick?: (row: T) => void;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!sort || !col?.sortValue) return rows;
    const get = col.sortValue;
    return [...rows].sort((a, b) => {
      const x = get(a),
        y = get(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, columns, sort]);

  const toggle = (key: string) =>
    setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  const cellClass = (c: Column<T>, head = false) =>
    cx(
      head
        ? "px-3 py-1 max-[560px]:p-0"
        : "px-3 py-[11px] align-middle max-[560px]:p-0 max-[560px]:text-left max-[560px]:first:w-full max-[560px]:first:font-semibold",
      c.align === "right" ? "text-right tabular-nums" : c.align === "center" ? "text-center" : "text-left",
      head && "text-sm font-semibold whitespace-nowrap text-gray",
      head && !c.sortValue && "max-[560px]:hidden",
      head && c.special && "text-accent",
      !head && c.special && "font-semibold text-accent",
    );

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-x-0 border-spacing-y-1.5 text-base max-[560px]:block">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="max-[560px]:block">
          <tr className="max-[560px]:flex max-[560px]:flex-wrap max-[560px]:gap-x-4">
            {columns.map((c) => {
              const dir = sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined;
              const head = txt(c.header);
              return (
                <th key={c.key} className={cellClass(c, true)} aria-sort={c.sortValue ? (dir ?? "none") : undefined}>
                  {c.sortValue ? (
                    <button
                      type="button"
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 hover:text-ink focus-visible:text-ink focus-visible:outline-none data-dir:text-ink max-[560px]:min-h-[44px]"
                      data-dir={dir}
                      onClick={() => toggle(c.key)}
                    >
                      {head}
                      <span aria-hidden="true">{dir === "ascending" ? "▲" : dir === "descending" ? "▼" : "↕"}</span>
                    </button>
                  ) : (
                    head
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="max-[560px]:grid max-[560px]:gap-2">
          {sorted.length === 0 ? (
            <tr className="max-[560px]:block">
              <td
                className="rounded-md bg-sheet-2 px-3 py-7 text-center text-gray max-[560px]:block"
                colSpan={columns.length}
              >
                {txt(empty)}
              </td>
            </tr>
          ) : (
            sorted.map((r, i) => {
              const tone = rowTone?.(r) ?? null;
              const newGroup = !!groupBy && i > 0 && groupBy(r) !== groupBy(sorted[i - 1]);
              const href = rowHref?.(r) ?? null;
              const clickable = !!href || !!onRowClick;
              const open = () => {
                if (href) window.open(href, "_blank", "noopener");
                else onRowClick?.(r);
              };
              return (
                <tr
                  key={rowKey(r)}
                  tabIndex={clickable ? 0 : undefined}
                  title={href ? "Opens in a new tab" : undefined}
                  onClick={
                    clickable
                      ? (e) => {
                          // a button, link or field inside the row does its own thing
                          if ((e.target as HTMLElement).closest("button, a, input, textarea, [role=button]")) return;
                          open();
                        }
                      : undefined
                  }
                  onKeyDown={
                    clickable
                      ? (e) => {
                          if (e.key === "Enter" && e.target === e.currentTarget) open();
                        }
                      : undefined
                  }
                  className={cx(
                    "[&>td]:transition-colors [&>td]:duration-100 [&>td:first-child]:rounded-l-md [&>td:last-child]:rounded-r-md",
                    "max-[560px]:flex max-[560px]:flex-wrap max-[560px]:gap-x-4 max-[560px]:gap-y-1 max-[560px]:rounded-md max-[560px]:px-3.5 max-[560px]:py-3 max-[560px]:[&>td]:bg-transparent!",
                    // the strip's colour is on its cells (their ends are rounded); on a phone it is on the row
                    tone === "green"
                      ? "[&>td]:bg-green/20 hover:[&>td]:bg-green/30 max-[560px]:bg-green/20"
                      : tone === "red"
                        ? "[&>td]:bg-red/20 hover:[&>td]:bg-red/30 max-[560px]:bg-red/20"
                        : specialRow?.(r)
                          ? "max-[560px]:bg-accent-soft [&>td]:bg-accent-soft [&>td:first-child]:font-semibold"
                          : "max-[560px]:bg-sheet-2 [&>td]:bg-sheet-2",
                    newGroup &&
                      "[&>td]:border-t-2 [&>td]:border-t-line max-[560px]:border-t-2 max-[560px]:border-t-line max-[560px]:[&>td]:border-t-0",
                    clickable &&
                      "cursor-pointer hover:[&>td]:bg-line focus-visible:outline-none focus-visible:[&>td]:bg-line max-[560px]:focus-visible:bg-line",
                  )}
                >
                  {columns.map((c, column) => (
                    <td key={c.key} className={cellClass(c)}>
                      {column > 0 && c.header !== "" && (
                        <span className="mr-1.5 text-sm font-normal text-gray min-[561px]:hidden">{txt(c.header)}</span>
                      )}
                      {txt(c.cell(r))}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
