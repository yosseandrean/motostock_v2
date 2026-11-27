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

function seedDatabase(databasePath: string, longContent: boolean): void {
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

  insertUnit.run({
    brand: withOptionalLongContent("Yamaha"),
    model: withOptionalLongContent("NMAX"),
    modelYear: "2020",
    licensePlate: withOptionalLongContent("B 4321 LSS"),
    color: "Hitam",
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
    notes: null,
    createdAt: now,
    updatedAt: now,
  });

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

export const test = base.extend<{ longContent: boolean }>({
  longContent: [false, { option: true }],
  baseURL: async ({ longContent }, use) => {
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
    seedDatabase(databasePath, longContent);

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
