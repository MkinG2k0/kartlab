import { Box, Layers, Scissors } from 'lucide-react'

export type EditorViewPresetsOptions = {
  objectsHidden: boolean
  visibilityDisabled: boolean
  setObjectsHidden: (hidden: boolean) => void
  cutsDisabled: boolean
  openCutReview?: () => void
}

export function EditorViewPresets({
  objectsHidden,
  visibilityDisabled,
  setObjectsHidden,
  cutsDisabled,
  openCutReview,
}: EditorViewPresetsOptions) {
  return (
    <fieldset className="mt-2 grid gap-1">
      <legend className="px-2 py-1 text-[10px] leading-[14px] font-[650] tracking-[0.035em] text-[var(--muted)]">Пресеты вида</legend>
      <button
        type="button"
        className={objectsHidden ? 'chosen' : ''}
        aria-pressed={objectsHidden}
        disabled={visibilityDisabled}
        title="Показать каркас, временно скрыв объекты"
        onClick={() => setObjectsHidden(true)}
      >
        <Layers aria-hidden="true" />
        <span>Каркас</span>
      </button>
      <button
        type="button"
        className={!objectsHidden ? 'chosen' : ''}
        aria-pressed={!objectsHidden}
        disabled={visibilityDisabled}
        title="Показать объекты, не меняя сохранённую видимость"
        onClick={() => setObjectsHidden(false)}
      >
        <Box aria-hidden="true" />
        <span>Объекты</span>
      </button>
      {openCutReview && (
        <button
          type="button"
          disabled={cutsDisabled}
          title={cutsDisabled ? 'Сначала завершите текущее действие' : 'Открыть карту резки в отчёте'}
          onClick={openCutReview}
        >
          <Scissors aria-hidden="true" />
          <span>Проверка резов</span>
        </button>
      )}
    </fieldset>
  )
}
