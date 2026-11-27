"use client";

import type { ReactNode } from "react";

type UnitRowUnit = {
  id: number;
  brand: string;
  model: string;
};

/**
 * A table row with a native, Unit-specific detail action. Shared by every
 * table that opens the Unit detail dialog so the row keeps its table semantics
 * and every action includes its visible label and Brand/Model context.
 */
export function UnitRow({
  unit,
  onOpen,
  children,
}: {
  unit: UnitRowUnit;
  onOpen: (id: number) => void;
  children: ReactNode;
}) {
  return (
    <tr>
      {children}
      <td>
        <button
          type="button"
          className="edit-button unit-detail-button"
          aria-label={`Detail ${unit.brand} ${unit.model}`}
          onClick={() => onOpen(unit.id)}
        >
          Detail
        </button>
      </td>
    </tr>
  );
}
