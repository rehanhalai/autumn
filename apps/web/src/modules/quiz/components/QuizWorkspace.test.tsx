import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { QuizWorkspace } from "@/modules/quiz"
import type { QuizCard } from "@/modules/quiz/types"

const mockCards: QuizCard[] = [
  {
    id: 1,
    doc_id: 7,
    prompt: "_____ allows the brain to reorganize neural pathways after learning.",
    answer: "Neuroplasticity",
    source_sentence_id: 10,
    source_text: "Neuroplasticity allows the brain to reorganize neural pathways after learning.",
    status: "active",
  },
  {
    id: 2,
    doc_id: 7,
    prompt: "Spaced _____ strengthens long term memory retention across review sessions.",
    answer: "repetition",
    source_sentence_id: 11,
    source_text: "Spaced repetition strengthens long term memory retention across review sessions.",
    status: "active",
  },
]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("QuizWorkspace", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("renders empty state when backend returns no cards", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([])))
    const onBackToSummary = vi.fn()

    render(<QuizWorkspace docId={7} shuffle={false} onBackToSummary={onBackToSummary} />)

    expect(await screen.findByText(/no cloze cards could be generated/i)).toBeInTheDocument()
    const backButtons = screen.getAllByRole("button", { name: /back to summary/i })
    await userEvent.click(backButtons[backButtons.length - 1])
    expect(onBackToSummary).toHaveBeenCalledTimes(1)
  })

  it("handles hint toggle, wrong answer, correct answer, skip, and completion", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith("/api/documents/7/cards") && init?.method === "POST") {
        return jsonResponse(mockCards)
      }
      if (url.endsWith("/api/cards/1/check")) {
        const payload = JSON.parse(String(init?.body)) as { user_answer: string }
        const correct = payload.user_answer.trim().toLowerCase() === "neuroplasticity"
        return jsonResponse({
          correct,
          expected_answer: "Neuroplasticity",
          match_score: correct ? 1.0 : 0.1,
          already_scored: correct,
          score: 0,
          total_answered: 1,
        })
      }
      if (url.endsWith("/api/cards/2/skip")) {
        return jsonResponse({ id: 2, status: "skipped" })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal("fetch", fetchMock)

    const onQuizAnswer = vi.fn()
    const onBackToSummary = vi.fn()

    render(
      <QuizWorkspace
        docId={7}
        shuffle={false}
        onBackToSummary={onBackToSummary}
        onQuizAnswer={onQuizAnswer}
      />
    )

    // Active state loads card 1 / 2 with judging cat
    expect(await screen.findByText("1 / 2")).toBeInTheDocument()
    const avatar = screen.getByRole("img", { name: /companion/i })
    expect(avatar).toHaveAttribute("src", "/images/companion/judging.webp")

    // Hint switches companion to gamer mood and reveals first letter
    await userEvent.click(screen.getByRole("button", { name: /^hint$/i }))
    expect(screen.getByText(/Hint: starts with "n"/i)).toBeInTheDocument()
    expect(avatar).toHaveAttribute("src", "/images/companion/gamer.webp")

    // Wrong answer switches companion to blep mood and stays on card 1
    const input = screen.getByRole("textbox", { name: /your answer/i })
    await userEvent.type(input, "wrong")
    await userEvent.click(screen.getByRole("button", { name: /submit answer/i }))
    await waitFor(() => {
      expect(avatar).toHaveAttribute("src", "/images/companion/blep.webp")
    })
    expect(onQuizAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ cardId: 1, correct: false })
    )
    expect(screen.getByText("1 / 2")).toBeInTheDocument()

    // Correct answer fills inline blank, switches to zen mood, and advances to card 2
    await userEvent.clear(input)
    await userEvent.type(input, "Neuroplasticity")
    await userEvent.click(screen.getByRole("button", { name: /submit answer/i }))
    await waitFor(() => {
      expect(avatar).toHaveAttribute("src", "/images/companion/zen.webp")
    })
    expect(onQuizAnswer).toHaveBeenCalledWith(expect.objectContaining({ cardId: 1, correct: true }))
    expect(await screen.findByText("2 / 2", {}, { timeout: 4000 })).toBeInTheDocument()

    // Skip sentence completes quiz and switches to laser mood
    await userEvent.click(screen.getByRole("button", { name: /skip sentence/i }))
    expect(await screen.findByText(/quiz complete/i)).toBeInTheDocument()
    expect(screen.getByRole("img", { name: /companion/i })).toHaveAttribute(
      "src",
      "/images/companion/laser.webp"
    )
    expect(screen.getByRole("button", { name: /retry \(shuffled\)/i })).toBeInTheDocument()
  })
})
