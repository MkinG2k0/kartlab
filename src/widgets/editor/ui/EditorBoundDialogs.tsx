import { backup } from '@/entities/project/repository'
import type { EditorViewContext } from '../model/editorViewContext'
import { EditorDialogs } from './EditorDialogs'

export function EditorBoundDialogs({ props, session, drawing, editing }: EditorViewContext) {
  const { project: committedProject, customObjects, template, onOpenCustomBuilder } = props
  const {
    p,
    sel,
    objects,
    modal,
    cad,
    commit,
    tx,
    setPickMode,
    preferences: { addTab, changeAddTab },
    exporting: { busy, exportFile, stepProgress },
  } = session
  const {
    selection: { selected },
    placement: { addSceneObject, positionOnPlane, startCatalogPlacement, startCatalogRoute, addRouteNow },
  } = drawing
  const {
    close,
    naming: { initialName, saveName },
    visible,
    visibleObjects,
  } = editing
  return (
    <EditorDialogs
      modal={modal}
      close={close}
      name={{ initial: initialName, save: saveName }}
      joints={{
        project: p,
        selected: sel,
        warnings: cad.warnings,
        retry: cad.retry,
        apply: (joints) => {
          commit({ joints })
          close()
        },
      }}
      catalog={{
        initialTab: addTab,
        existingObjects: objects,
        existingParts: p.parts,
        customObjects,
        allowCustom: !template,
        selectedPartIds: selected.filter((part) => !part.route).map((part) => part.id),
        onTabChange: changeAddTab,
        onOpenBuilder: (customId) => onOpenCustomBuilder(customId),
        onAddNow: (draft) => {
          addSceneObject(draft, positionOnPlane())
          close()
        },
        onStartPlace: (draft) => startCatalogPlacement(draft, false),
        onStartPlaceTwoPoint: (draft) => startCatalogPlacement(draft, true),
        onStartPickPlateLines: (draft) => {
          close()
          addSceneObject(draft, positionOnPlane())
          setPickMode('plateLines')
        },
        onAddRouteNow: (draft) => {
          addRouteNow(draft, positionOnPlane())
          close()
        },
        onStartRoute: startCatalogRoute,
      }}
      output={{
        project: committedProject,
        visibleCount: visible.length + visibleObjects.length,
        hasJoints: Boolean(p.joints?.length),
        hasPreview: Boolean(tx.kind),
        cuts: cad,
        busy,
        stepProgress,
        onExport: (format) => {
          if (format === 'json') {
            backup(committedProject, customObjects)
            close()
          } else {
            exportFile(format)
          }
        },
      }}
    />
  )
}
