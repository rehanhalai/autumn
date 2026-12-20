import { useEffect, useRef } from "react"

export function useScrollToSentence(activeSentenceId: number | null) {
  const itemRefs = useRef<Map<number, HTMLLIElement>>(new Map())

  useEffect(() => {
    if (activeSentenceId === null) {
      return
    }
    const target = itemRefs.current.get(activeSentenceId)
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [activeSentenceId])

  const setSentenceRef = (id: number) => (node: HTMLLIElement | null) => {
    if (node) {
      itemRefs.current.set(id, node)
    } else {
      itemRefs.current.delete(id)
    }
  }

  return { setSentenceRef }
}
