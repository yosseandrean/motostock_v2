import { execFileSync, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { test as base } from "@playwright/test";

const TEST_PASSWORD = "browser-test-password";

type SalesTrendScenario = "default" | "empty" | "single" | "multi" | "loss";

function seedDatabase(
  databasePath: string,
  longContent: boolean,
  salesTrendScenario: SalesTrendScenario
): void {
  const database = new Database(databasePath);
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const withOptionalLongContent = (value: string): string =>
    longContent ? `${value} ${"Konten panjang ".repeat(20)}` : value;
  const insertUnit = database.prepare(`
    INSERT INTO units (
      brand, model, modelYear, licensePlate, color, buyPrice, cost, sellPrice,
      dateBought, dateSold, salesPerson, nameOnRegistration, chassisSerialNumber,
      engineSerialNumber, boughtFrom, notes, createdAt, updatedAt
    ) VALUES (
      @brand, @model, @modelYear, @licensePlate, @color, @buyPrice, @cost,
      @sellPrice, @dateBought, @dateSold, @salesPerson, @nameOnRegistration,
      @chassisSerialNumber, @engineSerialNumber, @boughtFrom, @notes,
      @createdAt, @updatedAt
    )
  `);

  insertUnit.run({
    brand: withOptionalLongContent("Honda"),
    model: withOptionalLongContent("Supra X"),
    modelYear: "2018",
    licensePlate: withOptionalLongContent("B 1234 TST"),
    color: "",
    buyPrice: 10_000_000,
    cost: 1_000_000,
    sellPrice: null,
    dateBought: now - 120 * day,
    dateSold: null,
    salesPerson: null,
    nameOnRegistration: null,
    chassisSerialNumber: null,
    engineSerialNumber: null,
    boughtFrom: null,
    notes: "Catatan panjang untuk menguji pengguliran dialog. ".repeat(120),
    createdAt: now,
    updatedAt: now,
  });

  const soldUnitDefaults = {
    brand: "Honda",
    model: "Trend Test",
    modelYear: "2022",
    color: "Hitam",
    salesPerson: "Andi",
    nameOnRegistration: null,
    chassisSerialNumber: null,
    engineSerialNumber: null,
    boughtFrom: null,
    notes: null,
    createdAt: now,
    updatedAt: now,
  };

  if (salesTrendScenario !== "empty") {
    insertUnit.run({
      ...soldUnitDefaults,
      brand: withOptionalLongContent("Yamaha"),
      model: withOptionalLongContent("NMAX"),
      modelYear: "2020",
      licensePlate: withOptionalLongContent("B 4321 LSS"),
      buyPrice: 20_000_000,
      cost: 1_000_000,
      sellPrice: 15_000_000,
      dateBought: now - 200 * day,
      dateSold: now,
      salesPerson: withOptionalLongContent("Andi"),
      nameOnRegistration: "Budi",
      chassisSerialNumber: "CHASSIS-LOSS",
      engineSerialNumber: "ENGINE-LOSS",
      boughtFrom: "Leasing",
    });
  }

  const trendSales: Record<
    Exclude<SalesTrendScenario, "default" | "empty">,
    Array<{
      licensePlate: string;
      buyPrice: number;
      cost: number;
      sellPrice: number;
      dateSold: number;
    }>
  > = {
    single: [
      {
        licensePlate: "TREND-SINGLE",
        buyPrice: 10_000_000,
        cost: 500_000,
        sellPrice: 13_000_000,
        dateSold: Date.UTC(2025, 0, 15, 12),
      },
    ],
    multi: [
      {
        licensePlate: "TREND-JAN",
        buyPrice: 8_000_000,
        cost: 500_000,
        sellPrice: 11_000_000,
        dateSold: Date.UTC(2025, 0, 10, 12),
      },
      {
        licensePlate: "TREND-MAR",
        buyPrice: 12_000_000,
        cost: 1_000_000,
        sellPrice: 18_000_000,
        dateSold: Date.UTC(2025, 2, 10, 12),
      },
    ],
    loss: [
      {
        licensePlate: "TREND-LOSS",
        buyPrice: 18_350_000,
        cost: 0,
        sellPrice: 15_000_000,
        dateSold: Date.UTC(2025, 1, 10, 12),
      },
    ],
  };

  if (
    salesTrendScenario === "single" ||
    salesTrendScenario === "multi" ||
    salesTrendScenario === "loss"
  ) {
    for (const [index, sale] of trendSales[salesTrendScenario].entries()) {
      insertUnit.run({
        ...soldUnitDefaults,
        licensePlate: sale.licensePlate,
        buyPrice: sale.buyPrice,
        cost: sale.cost,
        sellPrice: sale.sellPrice,
        dateBought: sale.dateSold - 30 * day,
        dateSold: sale.dateSold,
        chassisSerialNumber: `CHASSIS-TREND-${index}`,
        engineSerialNumber: `ENGINE-TREND-${index}`,
      });
    }
  }

  database.close();
}

async function availablePort(): Promise<number> {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });

  const address = listener.address();
  if (address === null || typeof address === "string") {
    throw new Error("Could not allocate a browser-test server port");
  }
  const { port } = address;
  await new Promise<void>((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

async function waitForServer(
  url: string,
  server: ChildProcess,
  output: () => string
): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Browser-test server exited early:\n${output()}`);
    }

    try {
      const response = await fetch(`${url}/login`);
      if (response.ok) {
        return;
      }
    } catch {
      // The server has not started listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Browser-test server did not become ready:\n${output()}`);
}

export const test = base.extend<{
  longContent: boolean;
  salesTrendScenario: SalesTrendScenario;
}>({
  longContent: [false, { option: true }],
  salesTrendScenario: ["default", { option: true }],
  baseURL: async ({ longContent, salesTrendScenario }, use) => {
    const databaseDirectory = mkdtempSync(
      path.join(tmpdir(), "motostock-browser-test-")
    );
    const databasePath = path.join(databaseDirectory, "test.db");
    const env = {
      ...process.env,
      DATABASE_URL: `file:${databasePath}`,
      SESSION_SECRET: "browser-test-session-secret",
      SHARED_PASSWORD: TEST_PASSWORD,
    };

    execFileSync(
      process.execPath,
      [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"],
      { env, stdio: "pipe" }
    );
    seedDatabase(databasePath, longContent, salesTrendScenario);

    const port = await availablePort();
    const url = `http://127.0.0.1:${port}`;
    const server = spawn(
      process.execPath,
      [
        path.resolve("node_modules/next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      { env, stdio: ["ignore", "pipe", "pipe"] }
    );
    let serverOutput = "";
    server.stdout?.on("data", (chunk: Buffer) => {
      serverOutput += chunk.toString();
    });
    server.stderr?.on("data", (chunk: Buffer) => {
      serverOutput += chunk.toString();
    });

    try {
      await waitForServer(url, server, () => serverOutput);
      await use(url);
    } finally {
      if (server.exitCode === null && server.signalCode === null) {
        const exited = once(server, "exit");
        server.kill("SIGTERM");
        await exited;
      }
      rmSync(databaseDirectory, { recursive: true, force: true });
    }
  },
});
