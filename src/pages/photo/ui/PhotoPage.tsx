import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, Focus, Camera } from 'lucide-react'
import type { Project } from '@/entities/project'
import { manufacturingProject, useJoints } from '@/features/manufacturing'
import { download } from '@/shared/lib/download'
import type { Projection3d } from '@/shared/lib/viewport'
import { createPhotoScene, type PhotoBackground, type PhotoView } from '../lib/photoScene'

type Props = { project: Project; back: () => void }
const viewLabels: Record<PhotoView, string> = { iso: '3D', front: 'Спереди', side: 'Сбоку', top: 'Сверху' }
const views = Object.keys(viewLabels) as PhotoView[]
const photoProjectionPref = 'kartlab.photoProjection3d'

function readProjection(): Projection3d {
  try {
    const saved = localStorage.getItem(photoProjectionPref) ?? localStorage.getItem('kartlab.projection3d')
    return saved === 'perspective' ? 'perspective' : 'orthographic'
  } catch {
    return 'orthographic'
  }
}

export default function PhotoPage({ project, back }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const viewer = useRef<ReturnType<typeof createPhotoScene> | null>(null)
  const [projection, setProjection] = useState(readProjection)
  const [background, setBackground] = useState<PhotoBackground>('dark')
  const [sceneError, setSceneError] = useState('')
  const [captureError, setCaptureError] = useState('')
  const [capturing, setCapturing] = useState(false)
  const physical = useMemo(() => manufacturingProject(project), [project])
  const cad = useJoints(physical)
  const empty = !project.parts.some((part) => !part.hidden) && !project.objects?.some((object) => !object.hidden)

  useEffect(() => {
    if (!stage.current) return
    try {
      const current = createPhotoScene(stage.current, () => {
        setSceneError('Трёхмерный вид остановился. Откройте фоторежим заново.')
      })
      viewer.current = current
      return () => {
        viewer.current = null
        current.dispose()
      }
    } catch {
      setSceneError('Для фоторежима нужен браузер с поддержкой WebGL 2.')
    }
  }, [])

  useEffect(() => {
    viewer.current?.setProjection(projection)
  }, [projection])

  useEffect(() => {
    try {
      viewer.current?.setProject(physical, cad.cuts, project.parts)
    } catch {
      setSceneError('Не удалось построить 3D-модель для снимка.')
    }
  }, [physical, cad.cuts, project.parts])

  useEffect(() => {
    viewer.current?.setBackground(background)
  }, [background])

  function changeProjection(value: Projection3d) {
    setProjection(value)
    try {
      localStorage.setItem(photoProjectionPref, value)
    } catch {
      // The projection still applies for this session.
    }
  }

  async function savePhoto() {
    const current = viewer.current
    if (!current || sceneError || empty || cad.pending || capturing) return
    setCaptureError('')
    setCapturing(true)
    try {
      const blob = await current.capture()
      const name = project.name.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 100) || 'KartLab'
      if (viewer.current === current) download(blob, name + ' — снимок.png')
    } catch (error) {
      setCaptureError(error instanceof Error ? error.message : 'Не удалось сохранить снимок.')
    } finally {
      setCapturing(false)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--bg)]">
      <header className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-6">
        <button type="button" className="btn gap-2" onClick={back}><ArrowLeft aria-hidden="true" /> В редактор</button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 font-semibold"><Camera aria-hidden="true" /> Фоторежим</h1>
          <p className="truncate text-sm text-[var(--muted)]">{project.name}</p>
        </div>
        <button
          type="button"
          className="btn primary gap-2"
          disabled={empty || !!sceneError || cad.pending || capturing}
          onClick={() => void savePhoto()}
        >
          <Download aria-hidden="true" /> {capturing ? 'Сохраняю…' : 'Скачать PNG'}
        </button>
      </header>
      <section aria-label="Съёмка модели" className="flex flex-1 flex-col gap-3 p-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ракурс">
            {views.map((view) => (
              <button
                key={view}
                type="button"
                className="btn"
                disabled={empty || !!sceneError}
                onClick={() => viewer.current?.frame(view)}
              >
                {viewLabels[view]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn gap-2"
            disabled={empty || !!sceneError}
            onClick={() => viewer.current?.frame()}
          >
            <Focus aria-hidden="true" /> Вписать
          </button>
          <label className="ml-auto flex flex-wrap items-center gap-2" title="Плоские виды всегда ортографические">
            Проекция 3D
            <select
              className="rounded border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5"
              value={projection}
              onChange={(event) => changeProjection(event.target.value as Projection3d)}
            >
              <option value="orthographic">Ортографическая</option>
              <option value="perspective">Перспективная</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            Фон
            <select
              className="rounded border border-[var(--line)] bg-[var(--panel)] px-2 py-1.5"
              value={background}
              onChange={(event) => setBackground(event.target.value as PhotoBackground)}
            >
              <option value="dark">Тёмный</option>
              <option value="light">Светлый</option>
              <option value="transparent">Прозрачный</option>
            </select>
          </label>
        </div>
        {captureError && <p role="alert" className="text-sm text-red-300">{captureError}</p>}
        <div className="relative min-h-[50dvh] flex-1 overflow-hidden rounded-xl border border-[var(--line)] bg-[#20232b]">
          <div
            ref={stage}
            className="absolute inset-0"
            style={background === 'transparent' ? {
              backgroundImage: 'repeating-conic-gradient(#292d36 0% 25%, #22252d 0% 50%)',
              backgroundSize: '24px 24px',
            } : undefined}
          />
          {(sceneError || empty) && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center" role="status">
              {sceneError || 'Нет видимых деталей. Включите их видимость в редакторе.'}
            </p>
          )}
        </div>
        {cad.pending ? (
          <p role="status" className="text-sm text-[var(--muted)]">Уточняем геометрию стыков для снимка…</p>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            ЛКМ — вращение · ПКМ — сдвиг · Колесо — масштаб
          </p>
        )}
        {!cad.pending && cad.warnings.length > 0 && (
          <details className="text-sm text-[var(--muted)]">
            <summary className="cursor-pointer">Замечания по стыкам ({cad.warnings.length})</summary>
            <ul className="list-disc space-y-1 px-5 pt-1">
              {cad.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
            </ul>
          </details>
        )}
      </section>
    </main>
  )
}
