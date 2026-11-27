import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { test } from "./fixtures";

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Kata sandi").fill("browser-test-password");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL("/");
}

const TABLE_PAGES = [
  {
    route: "/",
    headings: ["Inventori"],
  },
  {
    route: "/dashboard",
    headings: ["Umur Tersedia", "Unit Stale", "Per Merek", "Per Model"],
  },
  {
    route: "/sales",
    headings: [
      "Data tren Penjualan per periode",
      "Per Merek",
      "Per Model",
      "Per Sales Person",
      "Penjualan Rugi",
    ],
  },
  {
    route: "/checklist",
    headings: ["Nomor Rangka Kosong", "Warna Kosong", "Nama di STNK Kosong"],
  },
] as const;

test.use({ longContent: true });

for (const width of [320, 768]) {
  for (const tablePage of TABLE_PAGES) {
    test(`table regions scroll by keyboard on ${tablePage.route} at ${width}px with long content`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await login(page);
      await page.goto(tablePage.route);
      if (tablePage.route === "/sales") {
        await page.locator("summary", { hasText: "Lihat data tren" }).click();
      }

      const wrappers = page.locator(".table-wrap");
      await expect(wrappers).toHaveCount(tablePage.headings.length);

      for (const [index, headingText] of tablePage.headings.entries()) {
        const region = wrappers.nth(index);
        await expect(region).toHaveRole("region");
        await expect(region).toHaveAttribute("tabindex", "0");
        await expect(region).toHaveAccessibleName(new RegExp(headingText));

        const headingId = await region.getAttribute("aria-labelledby");
        expect(headingId).not.toBeNull();
        const heading = page.locator(`#${headingId}`);
        await expect(heading).toBeVisible();
        await expect(heading).toContainText(headingText);

        await expect(region.getByRole("table")).toHaveCount(1);
        await expect(region.getByRole("row").first()).toBeVisible();
        await expect(region.getByRole("columnheader").first()).toBeVisible();

        await region.focus();
        await expect(region).toBeFocused();
        const hasOverflow = await region.evaluate(
          (element: HTMLElement) => element.scrollWidth > element.clientWidth
        );
        if (hasOverflow) {
          await region.press("ArrowRight");
          await expect
            .poll(() =>
              region.evaluate((element: HTMLElement) => element.scrollLeft)
            )
            .toBeGreaterThan(0);
        }
      }

      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth
        )
      ).toBe(true);

      const axeResults = await new AxeBuilder({ page })
        .withRules(["scrollable-region-focusable"])
        .analyze();
      expect(axeResults.violations).toEqual([]);
    });
  }
}
