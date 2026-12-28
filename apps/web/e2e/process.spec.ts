import { expect, test } from "@playwright/test"

test("streams summary via POST /api/summary and displays resource + summary panes", async ({
  page,
}) => {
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
        cleaned_text: "Active recall improves memory. Spaced repetition builds retention.",
        token_count: 12,
        summary: "Active recall strengthens long-term memory.",
        created_at: "2026-12-24T00:00:00Z",
        updated_at: "2026-12-24T00:00:00Z",
      }),
    })
  })

  await page.route("**/api/summary", async (route) => {
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({ doc_id: 1, job_id: 1, status: "running" }),
    })
  })

  await page.route("**/api/jobs/events", async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
      body: 'event: job_status\ndata: {"doc_id": 1, "job_id": 1, "status": "completed", "title": "Active Recall"}\n\n',
    })
  })

  await page.goto("/")

  await expect(page.getByText("No saved summaries yet.")).toBeVisible()
  await page
    .getByRole("textbox", { name: /paste pdf, url, or raw text/i })
    .fill("Active recall improves memory. Spaced repetition builds retention.")
  await page.getByRole("button", { name: /summarize input/i }).click()

  await expect(page.getByText("Active recall strengthens long-term memory.")).toBeVisible()
  await expect(page.getByText(/summarization done/i)).toBeVisible()
  await expect(page.getByRole("button", { name: /auto generate flash notes/i })).toBeVisible()
})

test("displays inline error alert when backend returns 413 token limit exceeded", async ({
  page,
}) => {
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

  await page.route("**/api/summary", async (route) => {
    await route.fulfill({
      status: 413,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Input exceeds maximum of 25000 tokens." }),
    })
  })

  await page.goto("/")

  await page
    .getByRole("textbox", { name: /paste pdf, url, or raw text/i })
    .fill("Oversized input text")
  await page.getByRole("button", { name: /summarize input/i }).click()

  await expect(page.getByText("Input exceeds maximum of 25000 tokens.")).toBeVisible()
  await expect(page.getByRole("button", { name: /try again/i })).toBeVisible()
})
