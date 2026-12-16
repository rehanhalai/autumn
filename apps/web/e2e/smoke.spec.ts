import { expect, test } from "@playwright/test"

test("loads starter page connected to FastAPI /api/health", async ({ page }) => {
  await page.goto("/")

  await expect(page.getByRole("heading", { name: "Autumn" })).toBeVisible()
  await expect(page.getByText("API health: ok")).toBeVisible()
})
