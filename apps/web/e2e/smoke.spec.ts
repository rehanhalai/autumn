import { expect, test } from "@playwright/test"

test("loads starter page with Autumn empty workspace", async ({ page }) => {
  await page.goto("/")

  await expect(page.getByText("Autumn").first()).toBeVisible()
  await expect(page.getByRole("button", { name: /start new/i })).toBeVisible()
  await expect(page.getByLabel("Total score")).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "What would you like to summarize?" })
  ).toBeVisible()
})
