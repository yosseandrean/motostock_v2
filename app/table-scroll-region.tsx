import type { ReactNode } from "react";

/** A keyboard-scrollable table region named by its visible heading. */
export function TableScrollRegion({
  labelledBy,
  children,
}: {
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <div
      className="table-wrap"
      role="region"
      aria-labelledby={labelledBy}
      tabIndex={0}
    >
      {children}
    </div>
  );
}
