import { useEffect, useState } from 'react'
import type { CameraView, Projection3d } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'
import type { AddModalTab } from '../ui/AddObjectModal'
import { changeCameraView, patchEditorViewSettings, visibleViewSettings, type EditorViewSettings } from './editorViewSettings'

const validGridStep = (step: number) => Number.isFinite(step) && step >= 0.001 && step <= 1e5
function initialSettings(): Settings {
  let lines = false
  let step = 10
  try {
    lines = localStorage.getItem('kartlab.showLines') === '1'
    const savedStep = Number(localStorage.getItem('kartlab.gridStep'))
    if (validGridStep(savedStep)) step = savedStep
  } catch {
    /* Keep the defaults for this session. */
  }
  return { plane: 'XY', height: 0, step, grid: true, snap: true, lines }
}
function initialToolbarIconsOnly() {
  try {
    return localStorage.getItem('kartlab.toolbarIconsOnly') === '1'
  } catch {
    return false
  }
}
const PROJECTION_3D_PREF = 'kartlab.projection3d'
function initialProjection3d(): Projection3d {
  try {
    if (localStorage.getItem(PROJECTION_3D_PREF) === 'perspective') return 'perspective'
  } catch {
    /* Keep the default for this session. */
  }
  return 'orthographic'
}

export function useEditorPreferences(showWarning: (message: string) => void) {
  const [viewSettings, setViewSettings] = useState<EditorViewSettings>(() => ({
    working: initialSettings(),
    view: '3D',
  }))
  const settings = visibleViewSettings(viewSettings)
  const [projection3d, setProjection3d] = useState(initialProjection3d)
  function changeProjection3d(value: Projection3d) {
    setProjection3d(value)
    try {
      localStorage.setItem(PROJECTION_3D_PREF, value)
    } catch {
      /* The preference remains usable without storage. */
    }
  }
  const [toolbarIconsOnly, setToolbarIconsOnly] = useState(initialToolbarIconsOnly)
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.showLines', settings.lines ? '1' : '0')
    } catch {
      /* The view works without storage. */
    }
  }, [settings.lines])
  useEffect(() => {
    if (!validGridStep(viewSettings.working.step)) return
    try {
      localStorage.setItem('kartlab.gridStep', String(viewSettings.working.step))
    } catch {
      /* Grid step stays set for this session. */
    }
  }, [viewSettings.working.step])
  useEffect(() => {
    try {
      localStorage.setItem('kartlab.toolbarIconsOnly', toolbarIconsOnly ? '1' : '0')
    } catch {
      /* The toolbar works even without storage. */
    }
  }, [toolbarIconsOnly])
  const [addTab, setAddTab] = useState<AddModalTab>(() => {
    try {
      const saved = localStorage.getItem('kartlab:add-tab')
      return saved === 'object' || saved === 'route' ? saved : 'primitive'
    } catch {
      return 'primitive'
    }
  })
  function changeAddTab(next: AddModalTab) {
    setAddTab(next)
    try {
      localStorage.setItem('kartlab:add-tab', next)
    } catch {
      // ignore storage errors
    }
  }
  function axisSettings(next: Partial<Settings>, durable = false) {
    const s = { ...(durable ? viewSettings.working : settings), ...next }
    if (!(validGridStep(s.step) && Math.abs(s.height) <= 1e7)) {
      showWarning('Проверьте шаг и высоту сетки')
      return
    }
    setViewSettings((prev) => patchEditorViewSettings(prev, next, durable))
  }

  function setCameraView(view: CameraView) {
    setViewSettings((prev) => changeCameraView(prev, view))
  }

  return {
    viewSettings, settings, projection3d, changeProjection3d, toolbarIconsOnly,
    setToolbarIconsOnly, addTab, changeAddTab, axisSettings, setCameraView,
  }
}
