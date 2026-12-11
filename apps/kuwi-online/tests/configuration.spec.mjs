import { expect, test } from "@playwright/test";

test("explains which services to configure before connecting a ledger", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Connect your ledger" })).toBeVisible();
  await expect(page.getByText("Add the Clerk and Convex settings to")).toBeVisible();
});
