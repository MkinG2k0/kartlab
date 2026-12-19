import { useState } from 'react'
import type { Project } from '@/entities/project'
import { assertExportReady, export3d, type useJoints } from '@/features/manufacturing'

type ExportContext = {
  committedProject: Project
  cad: ReturnType<typeof useJoints>
  hasPreview: () => boolean
  close: () => void
  message: (value: string) => void
}

export function useEditorExport({ committedProject, cad, hasPreview, close, message }: ExportContext) {
  const [busy, setBusy] = useState('')
  const [stepProgress, setStepProgress] = useState(0)
  async function exportFile(format: string) {
    try {
      assertExportReady(committedProject, format, { ...cad, hasPreview: hasPreview(), busy: Boolean(busy) })
    } catch (error) {
      message(error instanceof Error ? error.message : 'Экспорт недоступен')
      return
    }
    setBusy(format)
    setStepProgress(0)
    try {
      await export3d(committedProject, format, cad.cuts, setStepProgress, cad)
      close()
    } catch (e) {
      message(e instanceof Error ? e.message : 'Ошибка экспорта')
      close()
    } finally {
      setBusy('')
    }
  }
  return { busy, setBusy, stepProgress, setStepProgress, exportFile }
}
