import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatIDR } from "@/lib/format";
import { computeDashboard } from "@/lib/dashboard";
import type { AgingBucketKey, BreakdownRow } from "@/lib/dashboard";
import { SiteNav } from "@/app/site-nav";
import { TableScrollRegion } from "@/app/table-scroll-region";
import { UnitStaleTable } from "./unit-stale-table";

export const metadata: Metadata = {
  title: "Dashboard Inventori — Motostock",
};

export const dynamic = "force-dynamic";

const AGING_BUCKET_LABELS: Record<AgingBucketKey, string> = {
  "under-30": "Kurang dari 30 hari",
  "30-60": "30–60 hari",
  "60-90": "60–90 hari",
  "over-90": "Lebih dari 90 hari",
};

function BreakdownTable({
  label,
  rows,
  labelledBy,
}: {
  label: string;
  rows: BreakdownRow[];
  labelledBy: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="empty-state" role="status">
        Tidak ada data.
      </p>
    );
  }

  return (
    <TableScrollRegion labelledBy={labelledBy}>
      <table className="unit-table">
        <thead>
          <tr>
            <th scope="col">{label}</th>
            <th scope="col">Unit</th>
            <th scope="col">Modal</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>{row.key}</td>
              <td>{row.count}</td>
              <td>{formatIDR(row.invested)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScrollRegion>
  );
}

export default async function InventoryDashboardPage() {
  const units = await prisma.unit.findMany({
    select: {
      id: true,
      brand: true,
      model: true,
      color: true,
      licensePlate: true,
      buyPrice: true,
      cost: true,
      sellPrice: true,
      dateBought: true,
    },
  });
  const dashboard = computeDashboard(units, new Date());

  return (
    <>
      <SiteNav active="dashboard" />
      <main className="inventory-shell">
        <h1 className="inventory-title">Dashboard Inventori</h1>

        <section className="summary-grid">
          <div className="summary-card">
            <span className="summary-label">Unit Tersedia</span>
            <span className="summary-value">{dashboard.inStockCount}</span>
          </div>
          <div className="summary-card">
            <span className="summary-label">Total Modal</span>
            <span className="summary-value">
              {formatIDR(dashboard.totalInvested)}
            </span>
          </div>
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="inventory-aging-heading">
            Umur Tersedia
          </h2>
          <TableScrollRegion labelledBy="inventory-aging-heading">
            <table className="unit-table">
              <thead>
                <tr>
                  <th scope="col">Kelompok</th>
                  <th scope="col">Unit</th>
                  <th scope="col">Modal</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.agingBuckets.map((bucket) => (
                  <tr key={bucket.key}>
                    <td>{AGING_BUCKET_LABELS[bucket.key]}</td>
                    <td>{bucket.count}</td>
                    <td>{formatIDR(bucket.invested)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScrollRegion>
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="inventory-stale-heading">
            Unit Stale
          </h2>
          {dashboard.staleUnits.length === 0 ? (
            <p className="empty-state" role="status">
              Tidak ada unit stale.
            </p>
          ) : (
            <UnitStaleTable
              units={dashboard.staleUnits}
              labelledBy="inventory-stale-heading"
            />
          )}
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="inventory-by-brand-heading">
            Per Merek
          </h2>
          <BreakdownTable
            label="Merek"
            rows={dashboard.byBrand}
            labelledBy="inventory-by-brand-heading"
          />
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="inventory-by-model-heading">
            Per Model
          </h2>
          <BreakdownTable
            label="Model"
            rows={dashboard.byModel}
            labelledBy="inventory-by-model-heading"
          />
        </section>
      </main>
    </>
  );
}
