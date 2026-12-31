import { AlertCircle, ArrowRight, FileText, FileUp, Link2, X } from "lucide-react"
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react"

import { MAX_PDF_BYTES } from "@/modules/summary/api/summaryStream"
import type { SourceType, SummarySubmitPayload } from "@/modules/summary/types"
import { Alert, AlertDescription } from "@/shared/ui/alert"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Card, CardContent } from "@/shared/ui/card"
import { Textarea } from "@/shared/ui/textarea"

interface SourceInputProps {
  onSubmit: (payload: SummarySubmitPayload) => Promise<void> | void
  isProcessing: boolean
}

const BARE_DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:[/?#].*)?$/i

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

function normalizeUrl(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed || /\s/.test(trimmed)) {
    return null
  }
  if (isHttpUrl(trimmed)) {
    return trimmed
  }
  if (BARE_DOMAIN_PATTERN.test(trimmed)) {
    const candidate = `https://${trimmed}`
    return isHttpUrl(candidate) ? candidate : null
  }
  return null
}

function detectSourceType(value: string, selectedFile: File | null): SourceType {
  if (selectedFile) {
    return "pdf"
  }
  return normalizeUrl(value) ? "url" : "raw"
}

export function SourceInput({ onSubmit, isProcessing }: SourceInputProps) {
  const [inputValue, setInputValue] = useState("")
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dragDepthRef = useRef(0)

  const detectedMode = detectSourceType(inputValue, selectedFile)

  const applyPdfFile = (file: File | null) => {
    setValidationError(null)
    if (!file) {
      setSelectedFile(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ""
      }
      return
    }
    if (file.size > MAX_PDF_BYTES) {
      setSelectedFile(null)
      setValidationError("PDF files must be 5 MB or smaller.")
      return
    }
    setSelectedFile(file)
  }

  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files")

    const handleDragEnter = (event: DragEvent) => {
      if (isProcessing || !hasFiles(event)) {
        return
      }
      event.preventDefault()
      dragDepthRef.current += 1
      setIsDragging(true)
    }

    const handleDragOver = (event: DragEvent) => {
      if (isProcessing || !hasFiles(event)) {
        return
      }
      event.preventDefault()
    }

    const handleDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
      if (dragDepthRef.current === 0) {
        setIsDragging(false)
      }
    }

    const handleDrop = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return
      }
      event.preventDefault()
      dragDepthRef.current = 0
      setIsDragging(false)
      if (isProcessing) {
        return
      }
      const file = event.dataTransfer?.files?.[0] ?? null
      if (file) {
        applyPdfFile(file)
      }
    }

    window.addEventListener("dragenter", handleDragEnter)
    window.addEventListener("dragover", handleDragOver)
    window.addEventListener("dragleave", handleDragLeave)
    window.addEventListener("drop", handleDrop)
    return () => {
      window.removeEventListener("dragenter", handleDragEnter)
      window.removeEventListener("dragover", handleDragOver)
      window.removeEventListener("dragleave", handleDragLeave)
      window.removeEventListener("drop", handleDrop)
    }
  }, [isProcessing])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    applyPdfFile(event.target.files?.[0] ?? null)
  }

  const handleInputChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(event.target.value)
    if (validationError) {
      setValidationError(null)
    }
  }

  const submitCurrent = () => {
    setValidationError(null)

    if (selectedFile) {
      void onSubmit({ sourceType: "pdf", file: selectedFile })
      return
    }

    const trimmed = inputValue.trim()
    if (!trimmed) {
      setValidationError("Please paste some text to summarize.")
      return
    }

    const normalized = normalizeUrl(trimmed)
    if (normalized) {
      void onSubmit({ sourceType: "url", url: normalized })
      return
    }

    void onSubmit({ sourceType: "raw", text: trimmed })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitCurrent()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      submitCurrent()
    }
  }

  return (
    <Card
      className={`rounded-xl border py-0 shadow-none transition-colors ${
        isDragging ? "border-2 border-dashed border-primary bg-secondary" : "border-border bg-card"
      }`}
    >
      <CardContent className="p-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFileChange}
          disabled={isProcessing}
          className="sr-only"
          aria-label="Upload PDF file"
        />

        {isDragging ? (
          <div className="flex min-h-28 flex-col items-center justify-center gap-2 py-4 text-center">
            <div className="flex size-12 items-center justify-center rounded-md border border-primary/30 bg-background text-primary">
              <FileText className="size-6" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-foreground">Drop PDF to summarize</p>
            <p className="text-xs text-muted-foreground">Release to attach (up to 5 MB)</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-1.5">
            {selectedFile ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate text-sm font-medium text-foreground">
                    {selectedFile.name}
                  </span>
                  <span className="shrink-0 text-mono-sm font-mono text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove selected PDF"
                  onClick={() => applyPdfFile(null)}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            ) : null}

            <Textarea
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={isProcessing}
              aria-label="Paste PDF, URL, or raw text"
              placeholder="Paste a URL, drop a PDF, or type raw text..."
              className="min-h-9 resize-none border-0 bg-transparent p-1 text-sm text-foreground shadow-none placeholder:text-muted-foreground focus-visible:ring-0"
            />

            <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={isProcessing}
                  aria-label="Attach PDF"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <FileUp className="size-4" aria-hidden="true" />
                </Button>

                {detectedMode === "url" ? (
                  <Badge
                    variant="outline"
                    className="gap-1.5 rounded-sm border-border bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
                  >
                    <Link2 className="size-3" aria-hidden="true" />
                    <span>URL</span>
                  </Badge>
                ) : null}

                {detectedMode === "pdf" ? (
                  <Badge
                    variant="outline"
                    className="gap-1.5 rounded-sm border-border bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
                  >
                    <FileText className="size-3" aria-hidden="true" />
                    <span>PDF</span>
                  </Badge>
                ) : null}
              </div>

              <div className="flex items-center gap-2.5">
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  Enter to submit
                </span>
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={isProcessing}
                  aria-label="Summarize input"
                  className="rounded-sm"
                >
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {validationError ? (
              <Alert variant="destructive">
                <AlertCircle className="size-4" aria-hidden="true" />
                <AlertDescription>{validationError}</AlertDescription>
              </Alert>
            ) : null}
          </form>
        )}
      </CardContent>
    </Card>
  )
}
