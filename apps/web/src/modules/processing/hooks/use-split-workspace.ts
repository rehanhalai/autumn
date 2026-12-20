import { useState } from "react"

import { useProcessText } from "@/modules/processing/api/process-text"

export function useSplitWorkspace() {
  const [text, setText] = useState("")
  const [activeSentenceId, setActiveSentenceId] = useState<number | null>(null)
  const mutation = useProcessText()

  const handleSubmit = () => {
    setActiveSentenceId(null)
    mutation.mutate({ text })
  }

  const handleReset = () => {
    setText("")
    setActiveSentenceId(null)
    mutation.reset()
  }

  return {
    text,
    setText,
    activeSentenceId,
    setActiveSentenceId,
    handleSubmit,
    handleReset,
    data: mutation.data,
    isPending: mutation.isPending,
    errorMessage: mutation.error ? mutation.error.message : null,
  }
}
