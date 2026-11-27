"use client";

import { useState } from "react";
import { formatIDR } from "@/lib/format";
import type { StaleUnit } from "@/lib/dashboard";
import { UnitDetailDialog } from "@/app/unit-detail-dialog";
import { UnitRow } from "@/app/unit-row";
import { TableScrollRegion } from "@/app/table-scroll-region";

/**
 * The Dashboard "Unit Stale" table. The server page passes the serialized
 * stale rows; this component owns the selected Unit in browser state so its
 * detail action opens the dialog instead of navigating to a detail page.
 */
export function UnitStaleTable({
  units,
  labelledBy,
}: {
  units: StaleUnit[];
  labelledBy: string;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);

  return (
    <>
      <TableScrollRegion labelledBy={labelledBy}>
        <table className="unit-table">
          <thead>
            <tr>
              <th scope="col">Merek</th>
              <th scope="col">Model</th>
              <th scope="col">Warna</th>
              <th scope="col">Plat</th>
              <th scope="col">Umur (hari)</th>
              <th scope="col">Modal</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            {units.map((unit) => (
              <UnitRow key={unit.id} unit={unit} onOpen={setSelectedId}>
                <td>{unit.brand}</td>
                <td>{unit.model}</td>
                <td>{unit.color}</td>
                <td>{unit.licensePlate}</td>
                <td>{unit.age}</td>
                <td>{formatIDR(unit.invested)}</td>
              </UnitRow>
            ))}
          </tbody>
        </table>
      </TableScrollRegion>
      <UnitDetailDialog
        unitId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}
