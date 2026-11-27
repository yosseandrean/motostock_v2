"use client";

import { useState } from "react";
import { formatIDR } from "@/lib/format";
import type { SalesLoss } from "@/lib/sales";
import { UnitDetailDialog } from "@/app/unit-detail-dialog";
import { UnitRow } from "@/app/unit-row";
import { TableScrollRegion } from "@/app/table-scroll-region";

/**
 * The Penjualan "Penjualan Rugi" table. The server page passes the serialized
 * loss rows; this component owns the selected Unit in browser state so its
 * detail action opens the dialog instead of navigating to a detail page.
 */
export function LossTable({
  losses,
  labelledBy,
}: {
  losses: SalesLoss[];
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
              <th scope="col">Harga Jual</th>
              <th scope="col">Laba Kotor</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            {losses.map((loss) => (
              <UnitRow key={loss.id} unit={loss} onOpen={setSelectedId}>
                <td>{loss.brand}</td>
                <td>{loss.model}</td>
                <td>{formatIDR(loss.sellPrice)}</td>
                <td>
                  <span className="loss-value">
                    {formatIDR(loss.grossProfit)}
                  </span>
                </td>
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
