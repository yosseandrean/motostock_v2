import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { formatIDR, formatPercent } from "@/lib/format";
import { parseDateOnly } from "@/lib/calendar";
import { computeSalesSummary, resolvePeriod, SALES_PRESETS } from "@/lib/sales";
import type {
  SalesBreakdownRow,
  SalesPresetKey,
  SalesTrendPoint,
} from "@/lib/sales";
import { TREND_CHART_SERIES } from "@/lib/trend-chart";
import { MonthlyTrendChart } from "./MonthlyTrendChart";
import { PeriodFilter } from "./period-filter";
import { LossTable } from "./loss-table";
import { SiteNav } from "@/app/site-nav";
import { TableScrollRegion } from "@/app/table-scroll-region";

export const metadata: Metadata = {
  title: "Dashboard Penjualan — Motostock",
};

export const dynamic = "force-dynamic";

type SearchParams = {
  preset?: string;
  from?: string;
  to?: string;
};

function parsePreset(value: string | undefined): SalesPresetKey {
  return SALES_PRESETS.some((preset) => preset.key === value)
    ? (value as SalesPresetKey)
    : "this-month";
}

function BreakdownTable({
  label,
  rows,
  labelledBy,
}: {
  label: string;
  rows: SalesBreakdownRow[];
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
            <th scope="col">Pendapatan</th>
            <th scope="col">Laba Kotor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>{row.key}</td>
              <td>{row.count}</td>
              <td>{formatIDR(row.revenue)}</td>
              <td>{formatIDR(row.grossProfit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScrollRegion>
  );
}

function TrendTable({ points }: { points: SalesTrendPoint[] }) {
  return (
    <details className="trend-data">
      <summary>Lihat data tren</summary>
      <TableScrollRegion labelledBy="sales-trend-data-caption">
        <table className="unit-table">
          <caption id="sales-trend-data-caption">
            Data tren Penjualan per periode
          </caption>
          <thead>
            <tr>
              <th scope="col">Periode</th>
              <th scope="col">Pendapatan</th>
              <th scope="col">Laba Kotor</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.key}>
                <th scope="row">{point.label}</th>
                <td>{formatIDR(point.revenue)}</td>
                <td>{formatIDR(point.grossProfit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScrollRegion>
    </details>
  );
}

export default async function SalesDashboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const preset = parsePreset(params.preset);
  const from = params.from ?? "";
  const to = params.to ?? "";
  const now = new Date();

  const customValid =
    preset === "custom" &&
    parseDateOnly(from) instanceof Date &&
    parseDateOnly(to) instanceof Date;
  // An incomplete Custom range falls back to This month rather than All time.
  const period = customValid
    ? resolvePeriod("custom", now, { from, to })
    : resolvePeriod(preset === "custom" ? "this-month" : preset, now);

  const units = await prisma.unit.findMany({
    select: {
      id: true,
      brand: true,
      model: true,
      salesPerson: true,
      buyPrice: true,
      cost: true,
      sellPrice: true,
      dateSold: true,
    },
  });
  const summary = computeSalesSummary(units, period);

  return (
    <>
      <SiteNav active="penjualan" />
      <main className="inventory-shell">
        <h1 className="inventory-title">Dashboard Penjualan</h1>

        <PeriodFilter preset={preset} from={from} to={to} />

        <section className="summary-grid">
          <div className="summary-card">
            <span className="summary-label">Unit Terjual</span>
            <span className="summary-value">{summary.unitsSold}</span>
          </div>
          <div className="summary-card">
            <span className="summary-label">Pendapatan</span>
            <span className="summary-value summary-value--money">
              {formatIDR(summary.revenue)}
            </span>
          </div>
          <div className="summary-card">
            <span className="summary-label">Laba Kotor</span>
            <span className="summary-value">
              {formatIDR(summary.grossProfit)}
            </span>
          </div>
          <div className="summary-card">
            <span className="summary-label">Margin</span>
            <span className="summary-value">
              {summary.margin === null ? "—" : formatPercent(summary.margin)}
            </span>
          </div>
        </section>

        <section className="dashboard-section">
          <h2 className="section-title">Tren</h2>
          <script
            type="application/json"
            id="sales-trend"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(summary.trend),
            }}
          />
          <script
            type="application/json"
            id="sales-trend-series"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(TREND_CHART_SERIES),
            }}
          />
          {summary.trend.length === 0 ? (
            <p className="empty-state" role="status">
              Tidak ada data.
            </p>
          ) : (
            <figure className="trend-figure">
              <MonthlyTrendChart data={summary.trend} />
              <figcaption className="trend-caption">
                Tren Pendapatan dan Laba Kotor per periode. Data lengkap
                tersedia dalam tabel di bawah grafik.
              </figcaption>
            </figure>
          )}
          <TrendTable points={summary.trend} />
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="sales-by-brand-heading">
            Per Merek
          </h2>
          <BreakdownTable
            label="Merek"
            rows={summary.byBrand}
            labelledBy="sales-by-brand-heading"
          />
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="sales-by-model-heading">
            Per Model
          </h2>
          <BreakdownTable
            label="Model"
            rows={summary.byModel}
            labelledBy="sales-by-model-heading"
          />
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="sales-by-sales-person-heading">
            Per Sales Person
          </h2>
          <BreakdownTable
            label="Sales Person"
            rows={summary.bySalesPerson}
            labelledBy="sales-by-sales-person-heading"
          />
        </section>

        <section className="dashboard-section">
          <h2 className="section-title" id="sales-losses-heading">
            Penjualan Rugi
          </h2>
          {summary.losses.length === 0 ? (
            <p className="empty-state" role="status">
              Tidak ada penjualan rugi.
            </p>
          ) : (
            <LossTable
              losses={summary.losses}
              labelledBy="sales-losses-heading"
            />
          )}
        </section>
      </main>
    </>
  );
}
