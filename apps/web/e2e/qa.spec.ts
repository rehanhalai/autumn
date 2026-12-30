import { expect, test } from "@playwright/test"

test("switches from summary to Q&A chat, streams answer with citation, and returns to summary", async ({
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
        cleaned_text:
          "Mitochondria are the powerhouses of the cell. They generate ATP through cellular respiration.",
        token_count: 16,
        summary: "Mitochondria generate ATP for cellular energy.",
        created_at: "2026-12-28T00:00:00Z",
        updated_at: "2026-12-28T00:00:00Z",
      }),
    })
  })

  let asked = false

  await page.route("**/api/documents/1/qa", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      })
      return
    }
    asked = true
    await route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify({
        message_id: "qa-msg-1",
        status: "running",
        queue_position: 0,
        deduped: false,
      }),
    })
  })

  await page.route("**/api/jobs/events", async (route) => {
    if (!asked) {
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        },
        body: ": keep-alive\n\n",
      })
      return
    }
    const sseBody = [
      'event: qa.indexing\ndata: {"doc_id":1,"message_id":"qa-msg-1","message":"Indexing document for search..."}\n\n',
      'event: qa.retrieving\ndata: {"doc_id":1,"message_id":"qa-msg-1","message":"Searching relevant passages..."}\n\n',
      'event: qa.citations\ndata: {"doc_id":1,"message_id":"qa-msg-1","items":[{"chunk_id":1,"chunk_index":0,"snippet":"They generate ATP through cellular respiration.","score":0.82}]}\n\n',
      'event: qa.token\ndata: {"doc_id":1,"message_id":"qa-msg-1","text":"Mitochondria generate ATP [1]."}\n\n',
      'event: qa.done\ndata: {"doc_id":1,"message_id":"qa-msg-1","status":"completed","answer":"Mitochondria generate ATP [1].","citations":[{"chunk_id":1,"chunk_index":0,"snippet":"They generate ATP through cellular respiration.","score":0.82}]}\n\n',
    ].join("")

    await route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
      body: sseBody,
    })
  })

  await page.goto("/documents/1")

  await expect(page.getByText("Mitochondria generate ATP for cellular energy.")).toBeVisible()

  const questionInput = page.getByPlaceholder("Ask about this reading...")
  await questionInput.fill("What generates ATP in cells?")
  await questionInput.press("Enter")

  await expect(
    page.getByText("Each question is answered on its own from this document.")
  ).toBeVisible()
  await expect(page.getByText("What generates ATP in cells?")).toBeVisible()
  await expect(page.getByText("Mitochondria generate ATP [1].")).toBeVisible()

  const qaPane = page.getByRole("region", { name: "Q&A Chat" })
  await qaPane.getByRole("button", { name: "[1]" }).click()
  await expect(qaPane.getByText("They generate ATP through cellular respiration.")).toBeVisible()

  await page.getByRole("button", { name: /back to summary/i }).click()
  await expect(page.getByText("Mitochondria generate ATP for cellular energy.")).toBeVisible()
})
