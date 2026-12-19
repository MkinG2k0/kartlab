import type { CameraView } from '@/shared/lib/viewport'
import type { Settings } from '../lib/view'

export type EditorViewSettings = {
  working: Settings
  view: CameraView
  preview?: { plane: Settings['plane']; height?: number }
}

export function visibleViewSettings({ working, preview }: EditorViewSettings): Settings {
  if (!preview) return working
  return {
    ...working,
    plane: preview.plane,
    height: preview.height ?? (preview.plane === working.plane ? working.height : 0),
  }
}

export function changeCameraView(state: EditorViewSettings, view: CameraView): EditorViewSettings {
  if (view === '3D') {
    return state.view === '3D' && !state.preview ? state : { working: state.working, view }
  }
  if (state.view === view && state.preview?.plane === view) return state
  return { working: state.working, view, preview: { plane: view } }
}

export function patchEditorViewSettings(
  state: EditorViewSettings,
  patch: Partial<Settings>,
  durable: boolean,
): EditorViewSettings {
  const { plane, height, ...common } = patch
  if (durable || state.view === '3D' || plane !== undefined) {
    return {
      ...state,
      working: { ...state.working, ...patch },
      ...(plane !== undefined || height !== undefined ? { preview: undefined } : {}),
    }
  }
  return {
    ...state,
    working: { ...state.working, ...common },
    ...(height !== undefined ? { preview: { plane: visibleViewSettings(state).plane, height } } : {}),
  }
}
