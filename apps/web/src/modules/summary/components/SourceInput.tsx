import { AlertCircle, ArrowRight, FileText, Link2, Type, X } from "lucide-react"
import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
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

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

function detectSourceType(value: string): SourceType {
  const trimmed = value.trim().toLowerCase()
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return "url"
  }
  return "raw"
}

const MODE_LABELS: Record<SourceType, string> = {
  raw: "Text",
  url: "URL",
  pdf: "PDF",
}

function DetectedIcon({ mode }: { mode: SourceType }) {
  switch (mode) {
    case "pdf":
      return <FileText className="size-3.5" aria-hidden="true" />
    case "url":
      return <Link2 className="size-3.5" aria-hidden="true" />
    default:
      return <Type className="size-3.5" aria-hidden="true" />
  }
}

export function SourceInput({ onSubmit, isProcessing }: SourceInputProps) {
  const [mode, setMode] = useState<SourceType>("raw")
  const [inputValue, setInputValue] = useState("")
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const applyPdfFile = (file: File | null) => {
    setValidationError(null)
    if (!file) {
      setSelectedFile(null)
      setMode(detectSourceType(inputValue))
      return
    }
    if (file.size > MAX_PDF_BYTES) {
      setSelectedFile(null)
      setValidationError("PDF files must be 5 MB or smaller.")
      return
    }
    setSelectedFile(file)
    setMode("pdf")
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    applyPdfFile(event.target.files?.[0] ?? null)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (isProcessing) {
      return
    }
    const file = event.dataTransfer.files?.[0] ?? null
    if (file) {
      applyPdfFile(file)
    }
  }

  const handleInputChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = event.target.value
    setInputValue(nextValue)
    if (validationError) {
      setValidationError(null)
    }
    if (!selectedFile) {
      const detected = detectSourceType(nextValue)
      if (detected === "url") {
        setMode("url")
      } else if (mode === "url" && nextValue.trim() === "") {
        setMode("raw")
      } else if (mode !== "url") {
        setMode("raw")
      }
    }
  }

  const submitCurrent = () => {
    setValidationError(null)

    if (mode === "pdf" || selectedFile) {
      if (!selectedFile) {
        setValidationError("Select a PDF file (up to 5 MB) to summarize.")
        return
      }
      void onSubmit({ sourceType: "pdf", file: selectedFile })
      return
    }

    const trimmed = inputValue.trim()
    if (mode === "url" || isHttpUrl(trimmed)) {
      if (!isHttpUrl(trimmed)) {
        setValidationError("Enter a valid http:// or https:// URL.")
        return
      }
      void onSubmit({ sourceType: "url", url: trimmed })
      return
    }

    if (!trimmed) {
      setValidationError("Please paste some text to summarize.")
      return
    }
    void onSubmit({ sourceType: "raw", text: trimmed })
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submitCurrent()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault()
      submitCurrent()
    }
  }

  const selectMode = (nextMode: SourceType) => {
    setValidationError(null)
    if (nextMode === "pdf") {
      setMode("pdf")
      fileInputRef.current?.click()
      return
    }
    setSelectedFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
    setMode(nextMode)
    textareaRef.current?.focus()
  }

  return (
    <Card
      className={`border-border bg-card shadow-none transition-colors ${
        isDragging ? "border-primary bg-secondary" : ""
      }`}
      onDragOver={(event) => {
        event.preventDefault()
        if (!isProcessing) {
          setIsDragging(true)
        }
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <CardContent className="p-3">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Detected:</span>
              <Badge
                variant="outline"
                className="gap-1.5 rounded-sm border-border bg-secondary px-2 py-0.5 text-mono-sm font-mono text-foreground"
              >
                <DetectedIcon mode={mode} />
                <span>{MODE_LABELS[mode]}</span>
              </Badge>
            </div>

            <fieldset className="flex items-center gap-1 border-0 p-0" aria-label="Input mode">
              {(["pdf", "url", "raw"] as const).map((option) => {
                const active = mode === option
                return (
                  <Button
                    key={option}
                    type="button"
                    variant={active ? "secondary" : "ghost"}
                    size="xs"
                    disabled={isProcessing}
                    aria-pressed={active}
                    onClick={() => selectMode(option)}
                    className={`rounded-sm text-mono-sm font-mono ${
                      active
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {MODE_LABELS[option]}
                  </Button>
                )
              })}
            </fieldset>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            disabled={isProcessing}
            className="sr-only"
            aria-label="Upload PDF file"
          />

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

          <div className="flex items-end gap-3">
            <Textarea
              ref={textareaRef}
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              rows={2}
              disabled={isProcessing}
              aria-label="Paste PDF, URL, or raw text"
              placeholder={
                mode === "url"
                  ? "https://en.wikipedia.org/wiki/..."
                  : "Paste a URL, drop a PDF, or type raw text..."
              }
              className="min-h-14 flex-1 resize-none border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-0"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isProcessing}
              aria-label="Summarize input"
              className="size-10 shrink-0 rounded-sm"
            >
              <ArrowRight className="size-5" aria-hidden="true" />
            </Button>
          </div>

          {validationError ? (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{validationError}</AlertDescription>
            </Alert>
          ) : null}
        </form>
      </CardContent>
    </Card>
  )
}
