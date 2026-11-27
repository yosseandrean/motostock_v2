import { expect } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";
import { test } from "./fixtures";

type SerializedTrendPoint = {
  key: string;
  label: string;
  revenue: number;
  grossProfit: number;
};

const expectedIdr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

async function authenticate(request: APIRequestContext): Promise<void> {
  const response = await request.post("/api/login", {
    form: { password: "browser-test-password" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
}

async function getSalesTrend(
  request: APIRequestContext,
  path: string
): Promise<{ html: string; trend: SerializedTrendPoint[] }> {
  await authenticate(request);
  const response = await request.get(path);
  expect(response.ok()).toBe(true);

  const html = await response.text();
  return { html, trend: serializedTrend(html) };
}

function serializedTrend(html: string): SerializedTrendPoint[] {
  const match = html.match(
    /<script type="application\/json" id="sales-trend">(.*?)<\/script>/
  );
  expect(match, "serialized Sales trend").not.toBeNull();
  return JSON.parse(match![1]) as SerializedTrendPoint[];
}

function decodeHtmlText(value: string): string {
  return value
    .replace(/<[^>]+>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'");
}

function trendTableRows(html: string): string[][] {
  const table = html
    .match(/<table class="unit-table">[\s\S]*?<\/table>/g)
    ?.find((candidate) =>
      candidate.includes('<caption id="sales-trend-data-caption">')
    );
  expect(table, "semantic Sales trend table").toBeDefined();

  for (const heading of ["Periode", "Pendapatan", "Laba Kotor"]) {
    expect(table).toContain(`<th scope="col">${heading}</th>`);
  }

  const body = table!.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<t[hd](?:\s[^>]*)?>([\s\S]*?)<\/t[hd]>/g)].map(
      (cell) => decodeHtmlText(cell[1])
    )
  );
}

function expectedTrendRows(trend: SerializedTrendPoint[]): string[][] {
  return trend.map((point) => [
    point.label,
    expectedIdr.format(point.revenue),
    expectedIdr.format(point.grossProfit),
  ]);
}

test("Sales trend values are available through a keyboard disclosure without hover", async ({
  page,
}) => {
  await authenticate(page.request);
  await page.goto("/sales");

  const figure = page.getByRole("figure");
  await expect(figure).toContainText(
    "Tren Pendapatan dan Laba Kotor per periode"
  );
  await expect(figure).toContainText("Data lengkap tersedia dalam tabel");

  const disclosure = page.locator("summary", {
    hasText: "Lihat data tren",
  });
  await disclosure.focus();
  await disclosure.press("Enter");

  const table = page.getByRole("table", {
    name: "Data tren Penjualan per periode",
  });
  await expect(table).toBeVisible();
  const trend = JSON.parse(
    (await page.locator("#sales-trend").textContent()) ?? "null"
  ) as SerializedTrendPoint[];
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(trend.length);

  for (const [index, point] of trend.entries()) {
    const row = rows.nth(index);
    await expect(row.getByRole("rowheader")).toHaveText(point.label);
    await expect(row.getByRole("cell").nth(0)).toHaveText(
      expectedIdr.format(point.revenue)
    );
    await expect(row.getByRole("cell").nth(1)).toHaveText(
      expectedIdr.format(point.grossProfit)
    );
  }
});

test.describe("empty Sales trend", () => {
  test.use({ salesTrendScenario: "empty" });

  test("HTTP table and serialized trend are both empty", async ({
    request,
  }) => {
    const { html, trend } = await getSalesTrend(
      request,
      "/sales?preset=all-time"
    );
    expect(html).toContain("Tidak ada data.");
    expect(trend).toEqual([]);
    expect(trendTableRows(html)).toEqual([]);
  });
});

test.describe("multi-period Sales trend", () => {
  test.use({ salesTrendScenario: "multi" });

  test("HTTP table matches every serialized period including zero-filled months", async ({
    request,
  }) => {
    const { html, trend } = await getSalesTrend(
      request,
      "/sales?preset=custom&from=2025-01-01&to=2025-03-31"
    );
    expect(trend).toHaveLength(3);
    expect(trend.map((point) => point.revenue)).toEqual([
      11_000_000, 0, 18_000_000,
    ]);
    expect(trend.map((point) => point.grossProfit)).toEqual([
      2_500_000, 0, 5_000_000,
    ]);
    expect(trendTableRows(html)).toEqual(expectedTrendRows(trend));
  });
});

test.describe("loss-making Sales trend", () => {
  test.use({ salesTrendScenario: "loss" });

  test("HTTP table preserves the serialized negative Gross Profit", async ({
    request,
  }) => {
    const { html, trend } = await getSalesTrend(
      request,
      "/sales?preset=custom&from=2025-02-01&to=2025-02-28"
    );
    expect(trend.map((point) => point.revenue)).toEqual([0, 15_000_000, 0, 0]);
    expect(trend.map((point) => point.grossProfit)).toEqual([
      0, -3_350_000, 0, 0,
    ]);
    expect(trendTableRows(html)).toEqual(expectedTrendRows(trend));
  });
});

test.describe("single-period Sales trend", () => {
  test.use({ salesTrendScenario: "single" });

  test("HTTP table matches the serialized Period, Revenue, and Gross Profit", async ({
    request,
  }) => {
    const { html, trend } = await getSalesTrend(
      request,
      "/sales?preset=custom&from=2025-01-15&to=2025-01-15"
    );
    expect(trend).toHaveLength(1);
    expect(trendTableRows(html)).toEqual(expectedTrendRows(trend));
  });

  test("series use dash and marker treatments as well as color", async ({
    page,
  }) => {
    await authenticate(page.request);
    await page.goto("/sales");

    const grossProfitLine = page.locator(
      'path.recharts-line-curve[stroke="#22c55e"]'
    );
    await expect(grossProfitLine).toHaveAttribute("stroke-dasharray", "6 4");
    await expect(
      page.locator('path.recharts-line-curve[stroke="#fbbf24"]')
    ).not.toHaveAttribute("stroke-dasharray", /.+/);

    await page.goto("/sales?preset=custom&from=2025-01-15&to=2025-01-15");
    await expect(page.locator(".recharts-line-dots circle")).toHaveCount(2);
  });
});
