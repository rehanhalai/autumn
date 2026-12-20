import { expect, test } from "@playwright/test"

test("processes pasted text and highlights linked source sentence on badge click", async ({
  page,
}) => {
  await page.route("**/api/process", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sentences: [
          { id: 0, text: "Active recall improves memory.", score: 0.92 },
          { id: 1, text: "Spaced repetition builds retention.", score: 0.84 },
        ],
        summary: [
          {
            text: "Active recall strengthens long-term memory.",
            source_ids: [0],
          },
        ],
      }),
    })
  })

  await page.goto("/")

  await page
    .getByLabel("Source Text")
    .fill("Active recall improves memory. Spaced repetition builds retention.")
  await page.getByRole("button", { name: "Summarize" }).click()

  await expect(page.getByText("Active recall strengthens long-term memory.")).toBeVisible()

  await page.getByRole("button", { name: "Jump to source sentence S0" }).click()

  const highlighted = page.locator('li[data-sentence-id="0"]')
  await expect(highlighted).toHaveAttribute("data-active", "true")
})
