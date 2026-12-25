import { useCallback, useEffect, useRef, useState } from "react"

import { checkCardAnswer, generateOrLoadCards, skipQuizCard } from "@/modules/quiz/api/quizApi"
import type { CompanionMood, QuizAnswerEvent, QuizCard, QuizStatus } from "@/modules/quiz/types"

const CORRECT_REVEAL_HOLD_MS = 2500

const COMPANION_MESSAGES: Record<CompanionMood, string[]> = {
  judging: [
    "I'm squinting at you. The missing word is right there in the context.",
    "Skipped? Bold strategy. Let's see how you handle the next one.",
    "Take your time. I'll just sit here and judge silently.",
  ],
  zen: [
    "Wow, you actually got one. Do not let it go to your head.",
    "Inner peace achieved. Clean recall.",
    "Look at you actually reading the passage. Shocking, honestly.",
  ],
  blep: [
    "Swing and a miss. Check the clue and try that again.",
    "Not quite. My orange brain cell noticed the mismatch immediately.",
    "Close... or not. Give it another shot.",
  ],
  gamer: [
    "Hint activated. Locking in with maximum caffeine energy.",
    "First letter unlocked. You can take it from here.",
  ],
  laser: [
    "Finished. My laser eyes saw every single hesitation, by the way.",
    "Alright, calm down, laser brain. You finished the whole thing.",
  ],
}

function pickMessage(mood: CompanionMood, seed: number): string {
  const options = COMPANION_MESSAGES[mood]
  return options[Math.abs(seed) % options.length]
}

function shuffleCards<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function formatElapsedTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}

interface UseQuizSessionOptions {
  docId: number
  shuffle?: boolean
  onQuizAnswer?: (event: QuizAnswerEvent) => void
}

export function useQuizSession({ docId, shuffle = true, onQuizAnswer }: UseQuizSessionOptions) {
  const [status, setStatus] = useState<QuizStatus>("loading")
  const [cards, setCards] = useState<QuizCard[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [answerInput, setAnswerInput] = useState("")
  const [hintVisible, setHintVisible] = useState(false)
  const [revealedAnswer, setRevealedAnswer] = useState<string | null>(null)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [mood, setMood] = useState<CompanionMood>("judging")
  const [companionMessage, setCompanionMessage] = useState(pickMessage("judging", 0))
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const cardShownAtRef = useRef<number>(0)
  const advanceTimerRef = useRef<number | null>(null)

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
  }, [])

  const applyMood = useCallback((nextMood: CompanionMood, seed = 0) => {
    setMood(nextMood)
    setCompanionMessage(pickMessage(nextMood, seed))
  }, [])

  const loadCards = useCallback(async () => {
    clearAdvanceTimer()
    setStatus("loading")
    setErrorMessage(null)
    setCurrentIndex(0)
    setScore(0)
    setElapsedSeconds(0)
    setAnswerInput("")
    setHintVisible(false)
    setRevealedAnswer(null)
    setIsTransitioning(false)
    applyMood("judging", 0)

    try {
      const fetched = await generateOrLoadCards(docId)
      if (fetched.length === 0) {
        setCards([])
        setStatus("empty")
        return
      }
      setCards(shuffle ? shuffleCards(fetched) : fetched)
      cardShownAtRef.current = Date.now()
      setStatus("active")
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load quiz cards.")
      setStatus("error")
    }
  }, [applyMood, clearAdvanceTimer, docId, shuffle])

  useEffect(() => {
    let cancelled = false
    generateOrLoadCards(docId)
      .then((fetched) => {
        if (cancelled) {
          return
        }
        if (fetched.length === 0) {
          setCards([])
          setStatus("empty")
          return
        }
        setCards(shuffle ? shuffleCards(fetched) : fetched)
        cardShownAtRef.current = Date.now()
        setStatus("active")
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return
        }
        setErrorMessage(err instanceof Error ? err.message : "Failed to load quiz cards.")
        setStatus("error")
      })
    return () => {
      cancelled = true
      clearAdvanceTimer()
    }
  }, [clearAdvanceTimer, docId, shuffle])

  useEffect(() => {
    if (status !== "active" && status !== "checking") {
      return
    }
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [status])

  const advanceToNext = useCallback(
    (nextMoodOnAdvance: CompanionMood, seed: number) => {
      const isLast = currentIndex + 1 >= cards.length
      if (isLast) {
        setIsTransitioning(false)
        setRevealedAnswer(null)
        setHintVisible(false)
        setAnswerInput("")
        applyMood("laser", seed)
        setStatus("completed")
        return
      }

      setCurrentIndex((prev) => prev + 1)
      setAnswerInput("")
      setHintVisible(false)
      setRevealedAnswer(null)
      setIsTransitioning(false)
      cardShownAtRef.current = Date.now()
      applyMood(nextMoodOnAdvance, seed)
      setStatus("active")
    },
    [applyMood, cards.length, currentIndex]
  )

  const submitAnswer = useCallback(async () => {
    const activeCard = cards[currentIndex]
    const trimmed = answerInput.trim()
    if (!activeCard || !trimmed || status !== "active" || isTransitioning) {
      return
    }

    const responseTimeMs = Math.max(0, Date.now() - cardShownAtRef.current)
    setStatus("checking")
    try {
      const result = await checkCardAnswer(activeCard.id, trimmed, responseTimeMs)
      onQuizAnswer?.({
        cardId: activeCard.id,
        docId,
        correct: result.correct,
        matchScore: result.match_score,
        responseTimeMs,
        alreadyScored: result.already_scored,
        score: result.score,
        totalAnswered: result.total_answered,
      })

      if (result.correct) {
        setScore((prev) => prev + 1)
        setRevealedAnswer(result.expected_answer)
        applyMood("zen", currentIndex)
        advanceTimerRef.current = window.setTimeout(() => {
          advanceToNext("judging", currentIndex + 1)
        }, CORRECT_REVEAL_HOLD_MS)
      } else {
        applyMood("blep", currentIndex)
        setStatus("active")
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to check answer.")
      setStatus("active")
    }
  }, [
    advanceToNext,
    answerInput,
    applyMood,
    cards,
    currentIndex,
    docId,
    isTransitioning,
    onQuizAnswer,
    status,
  ])

  const skipCurrentCard = useCallback(async () => {
    const activeCard = cards[currentIndex]
    if (!activeCard || (status !== "active" && status !== "checking") || isTransitioning) {
      return
    }

    setIsTransitioning(true)
    try {
      await skipQuizCard(activeCard.id)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to skip card.")
      setIsTransitioning(false)
      return
    }

    advanceToNext("judging", currentIndex + 1)
  }, [advanceToNext, cards, currentIndex, isTransitioning, status])

  const revealHint = useCallback(() => {
    setHintVisible(true)
    applyMood("gamer", currentIndex)
  }, [applyMood, currentIndex])

  const retryShuffled = useCallback(() => {
    clearAdvanceTimer()
    setCards((prev) => shuffleCards(prev))
    setCurrentIndex(0)
    setScore(0)
    setElapsedSeconds(0)
    setAnswerInput("")
    setHintVisible(false)
    setRevealedAnswer(null)
    setIsTransitioning(false)
    cardShownAtRef.current = Date.now()
    applyMood("judging", 0)
    setStatus(cards.length > 0 ? "active" : "empty")
  }, [applyMood, cards.length, clearAdvanceTimer])

  const activeCard = cards[currentIndex] ?? null

  return {
    status,
    cards,
    activeCard,
    currentIndex,
    totalCards: cards.length,
    score,
    elapsedSeconds,
    answerInput,
    setAnswerInput,
    hintVisible,
    revealedAnswer,
    isTransitioning,
    mood,
    companionMessage,
    errorMessage,
    submitAnswer,
    skipCurrentCard,
    revealHint,
    retryShuffled,
    reload: loadCards,
  }
}
