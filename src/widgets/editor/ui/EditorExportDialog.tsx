import { Download } from 'lucide-react'
import { Modal } from '@/shared/ui'
import type { Project } from '@/entities/project'
import { exportReadiness, type ExportCadState, type ExportFormat } from '@/features/manufacturing'

const exportFormats = [
  ['step', 'STEP', 'Твёрдые тела для CAD · мм'],
  ['glb', 'GLB', '3D-модель с группами и цветами · м'],
  ['stl', 'STL', 'Треугольная сетка · мм'],
  ['json', 'JSON', 'Весь проект для KartLab'],
] as const

type Props = {
  project: Project
  visibleCount: number
  hasJoints: boolean
  hasPreview: boolean
  cuts: ExportCadState & { pending: boolean; progress: number; warnings: readonly string[] }
  busy: string
  stepProgress: number
  close: () => void
  onExport: (format: ExportFormat) => void
}

export function EditorExportDialog({
  project,
  visibleCount,
  hasJoints,
  hasPreview,
  cuts,
  busy,
  stepProgress,
  close,
  onExport,
}: Props) {
  const readiness = (format: ExportFormat) => exportReadiness(project, format, {
    ...cuts, hasPreview, busy: Boolean(busy),
  })
  const meshReadiness = readiness('glb')
  return (
    <Modal
      title="Экспорт проекта"
      close={() => {
        if (!busy) close()
      }}
    >
      <p>
        В 3D попадут только видимые элементы ({visibleCount}). Трубы сохраняются отдельно.
        {hasJoints
          ? ' Подрезка стыков и заглушки включены в геометрию.'
          : ' Для подрезки труб используйте «Стыки».'}
      </p>
      {hasPreview && (
        <p>
          Для экспорта 3D примените или отмените предварительное изменение. JSON содержит сохранённую версию.
        </p>
      )}
      {cuts.pending && <p>Расчёт стыков · {cuts.progress}%</p>}
      {!!cuts.warnings.length && (
        <p className="warning">Перед экспортом исправьте ошибки в разделе «Стыки». {cuts.warnings[0]}</p>
      )}
      {!meshReadiness.ready && (meshReadiness.reason === 'missing-cuts' || meshReadiness.reason === 'missing-template') && (
        <p className="warning">{meshReadiness.message}</p>
      )}
      <div className="export-list">
        {exportFormats.map(([key, title, description]) => (
          <button
            key={key}
            className="btn"
            disabled={!readiness(key).ready}
            onClick={() => onExport(key)}
          >
            <strong>{title}</strong>
            <span>
              {busy === key
                ? 'Построение модели… ' + (key === 'step' ? stepProgress + '%' : '')
                : description}
            </span>
            <Download />
          </button>
        ))}
      </div>
    </Modal>
  )
}
