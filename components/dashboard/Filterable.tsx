import type { ReactNode } from "react";

/** Wraps a list the class filter can narrow. `emptyLabel` appears only when the filter leaves nothing. */
export function Filterable({ children, emptyLabel }: { children: ReactNode; emptyLabel: string }) {
  return (
    <div data-filterable>
      <div className="filter-list">{children}</div>
      <div className="filter-empty hidden rounded-lg border border-dashed border-line-strong bg-sand/30 p-8 text-center text-sm text-muted">
        {emptyLabel}
      </div>
    </div>
  );
}
