import { SourcePane } from "@/modules/processing/components/SourcePane"
import { SummaryPane } from "@/modules/processing/components/SummaryPane"
import { TextInputPanel } from "@/modules/processing/components/TextInputPanel"
import { useSplitWorkspace } from "@/modules/processing/hooks/use-split-workspace"

export function SplitWorkspace() {
  const {
    text,
    setText,
    activeSentenceId,
    setActiveSentenceId,
    handleSubmit,
    handleReset,
    data,
    isPending,
    errorMessage,
  } = useSplitWorkspace()

  return (
    <div className="flex w-full flex-col gap-6">
      <TextInputPanel
        text={text}
        onChange={setText}
        onSubmit={handleSubmit}
        onReset={handleReset}
        isPending={isPending}
        errorMessage={errorMessage}
      />

      {data ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SummaryPane
            summary={data.summary}
            activeSentenceId={activeSentenceId}
            onSelectSource={setActiveSentenceId}
          />
          <SourcePane sentences={data.sentences} activeSentenceId={activeSentenceId} />
        </div>
      ) : null}
    </div>
  )
}
