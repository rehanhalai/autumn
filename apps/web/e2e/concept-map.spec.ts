import { expect, test } from "@playwright/test"

test("navigates from summary to concept map, inspects neighbor, and clears", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    })
  })

  await page.route("**/api/score", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ score: 0, total_answered: 0 }),
    })
  })

  await page.route("**/api/documents/1", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: 1,
        source_type: "raw",
        source_ref: null,
        cleaned_text:
          "Neuroplasticity allows the brain to reorganize itself. Active recall strengthens memory.",
        token_count: 14,
        summary: "Neuroplasticity and active recall support learning.",
        created_at: "2026-12-25T00:00:00Z",
        updated_at: "2026-12-25T00:00:00Z",
      }),
    })
  })

  await page.route("**/api/documents/1/concept-map", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        doc_id: 1,
        nodes: [
          {
            id: 1,
            label: "neuroplasticity",
            score: 0.94,
            is_center: true,
            sentence_ids: [10],
            sentences: [
              {
                id: 10,
                sentence_index: 0,
                text: "Neuroplasticity allows the brain to reorganize itself.",
              },
            ],
          },
          {
            id: 2,
            label: "active recall",
            score: 0.81,
            is_center: false,
            sentence_ids: [11],
            sentences: [
              {
                id: 11,
                sentence_index: 1,
                text: "Active recall strengthens memory.",
              },
            ],
          },
          {
            id: 3,
            label: "memory",
            score: 0.72,
            is_center: false,
            sentence_ids: [11],
            sentences: [
              {
                id: 11,
                sentence_index: 1,
                text: "Active recall strengthens memory.",
              },
            ],
          },
        ],
        edges: [
          { source_id: 1, target_id: 2, weight: 1 },
          { source_id: 2, target_id: 3, weight: 1 },
        ],
      }),
    })
  })

  await page.goto("/documents/1")

  const viewMapButton = page.getByRole("button", { name: /view concept map/i })
  await expect(viewMapButton).toBeVisible()
  await expect(page.getByRole("button", { name: /auto generate flash notes/i })).toBeVisible()

  await viewMapButton.click()
  await expect(page).toHaveURL(/\/documents\/1\/concept-map$/)
  await expect(page.getByRole("heading", { name: "neuroplasticity" })).toBeVisible()
  await expect(page.getByRole("link", { name: /read more on wikipedia/i })).toHaveAttribute(
    "href",
    "https://en.wikipedia.org/wiki/Special:Search?search=neuroplasticity"
  )

  const neighborChips = page.getByRole("complementary", { name: "Concept details" })
  await neighborChips.getByRole("button", { name: "active recall" }).click()
  await expect(page.getByRole("heading", { name: "active recall" })).toBeVisible()
  await expect(page.getByText("Active recall strengthens memory.")).toBeVisible()

  await page.getByRole("button", { name: "Clear" }).click()
  await expect(page.getByText(/click any concept bubble on the map/i)).toBeVisible()

  await page.getByRole("button", { name: /back to summary/i }).click()
  await expect(page).toHaveURL(/\/documents\/1$/)
})

test("shows empty state when concept map has fewer than 3 concepts", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    })
  })

  await page.route("**/api/score", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ score: 0, total_answered: 0 }),
    })
  })

  await page.route("**/api/documents/2/concept-map", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ doc_id: 2, nodes: [], edges: [] }),
    })
  })

  await page.goto("/documents/2/concept-map")

  await expect(page.getByText("Too few concepts to map")).toBeVisible()
  await expect(page.getByRole("button", { name: /back to summary/i }).first()).toBeVisible()
})
