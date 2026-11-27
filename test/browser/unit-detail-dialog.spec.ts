import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { test } from "./fixtures";

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Kata sandi").fill("browser-test-password");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL("/");
}

async function settleScrolling(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}

const TABLE_CASES = [
  {
    name: "Inventori",
    route: "/",
    unitName: "Honda Supra X",
    brand: "Honda",
    inStock: true,
  },
  {
    name: "Dashboard Inventori",
    route: "/dashboard",
    unitName: "Honda Supra X",
    brand: "Honda",
    inStock: true,
  },
  {
    name: "Dashboard Penjualan",
    route: "/sales",
    unitName: "Yamaha NMAX",
    brand: "Yamaha",
    inStock: false,
  },
  {
    name: "Data Bermasalah",
    route: "/checklist",
    unitName: "Honda Supra X",
    brand: "Honda",
    inStock: true,
  },
] as const;

for (const tableCase of TABLE_CASES) {
  test(`Unit details use native modal behavior in ${tableCase.name}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });

    await login(page);
    await page.goto(tableCase.route);

    const opener = page
      .getByRole("button", { name: `Detail ${tableCase.unitName}` })
      .first();
    await opener.focus();
    await opener.press("Enter");

    const dialog = page.getByRole("dialog", { name: "Detail Unit" });
    const closeButton = dialog.getByRole("button", { name: "Tutup" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("cell", { name: tableCase.brand })
    ).toBeVisible();
    await expect(closeButton).toBeFocused();

    await opener.evaluate((element: HTMLElement) => element.focus());
    await expect(closeButton).toBeFocused();

    await page.keyboard.press("Tab");
    if (tableCase.inStock) {
      await expect(dialog.getByRole("link", { name: "Jual" })).toBeFocused();
      await page.keyboard.press("Tab");
    }
    await expect(dialog.getByRole("link", { name: "Ubah" })).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    if (tableCase.inStock) {
      await expect(dialog.getByRole("link", { name: "Jual" })).toBeFocused();
      await page.keyboard.press("Shift+Tab");
    }
    await expect(closeButton).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();

    await opener.press("Enter");
    await expect(closeButton).toBeVisible();
    await closeButton.click();
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();

    await opener.press("Enter");
    await expect(closeButton).toBeVisible();
    await page.mouse.click(2, 2);
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();

    expect(errors).toEqual([]);
  });
}

test("long Unit details contain scrolling without locking the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 320 });
  await login(page);

  const opener = page
    .getByRole("button", { name: "Detail Honda Supra X" })
    .first();
  await opener.focus();
  await opener.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Detail Unit" });
  await expect(
    dialog.getByRole("cell", { name: /Catatan panjang/ })
  ).toBeVisible();

  const dimensions = await dialog.evaluate((element: HTMLDialogElement) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);

  await dialog.evaluate((element: HTMLDialogElement) => {
    element.scrollTop = element.scrollHeight;
  });
  const scrollBefore = await page.evaluate(() => window.scrollY);
  const bounds = await dialog.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(
    bounds!.x + bounds!.width / 2,
    bounds!.y + bounds!.height / 2
  );
  await page.mouse.wheel(0, 500);
  await settleScrolling(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);

  await page.mouse.move(2, 2);
  await page.mouse.wheel(0, 500);
  await settleScrolling(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
});
