import { expect, test } from "@playwright/test"

test("loads Total score in sidebar and updates live on quiz answer", async ({ page }) => {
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
      body: JSON.stringify({ score: 2, total_answered: 3 }),
    })
  })

  await page.route("**/api/documents/7/cards", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          id: 1,
          doc_id: 7,
          prompt: "_____ improves long term retention.",
          answer: "Recall",
          source_sentence_id: 10,
          source_text: "Recall improves long term retention.",
          status: "active",
        },
      ]),
    })
  })

  await page.route("**/api/cards/1/check", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        correct: true,
        expected_answer: "Recall",
        match_score: 1.0,
        already_scored: false,
        score: 3,
        total_answered: 4,
      }),
    })
  })

  await page.goto("/documents/7/quiz")

  const scoreRow = page.getByLabel("Total score")
  await expect(scoreRow).toBeVisible()
  await expect(scoreRow.getByText("2")).toBeVisible()

  await page.getByRole("textbox", { name: /your answer/i }).fill("Recall")
  await page.getByRole("button", { name: /submit answer/i }).click()

  await expect(scoreRow.getByText("3")).toBeVisible()
})

test("fails quietly in sidebar when GET /api/score errors", async ({ page }) => {
  await page.route("**/api/documents", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    })
  })

  await page.route("**/api/score", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "text/plain",
      body: "server error",
    })
  })

  await page.goto("/")

  await expect(
    page.getByRole("heading", { name: "What would you like to summarize?" })
  ).toBeVisible()
  const scoreRow = page.getByLabel("Total score")
  await expect(scoreRow).toBeVisible()
  await expect(scoreRow.getByText("—")).toBeVisible()
})
