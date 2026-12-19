import { Undo2, X } from 'lucide-react'
import type { Tool } from '../lib/view'

export type EditorPickMode = '' | 'symmetry' | 'refEdge' | 'plateLines' | 'linkObject' | 'linkObjectKeepPos'

type Props = {
  pickMode: EditorPickMode
  status: string
  tool: Tool
  pendingRouteName?: string
  placingName?: string
  showLines: boolean
  snap: boolean
  selection: boolean
  hasItems: boolean
  assembly?: { current: number; total: number; name: string }
  penCount: number
  undoPen: () => void
  finishPen: () => void
  reset: () => void
}

export function EditorStageHint({
  pickMode,
  status,
  tool,
  pendingRouteName,
  placingName,
  showLines,
  snap,
  selection,
  hasItems,
  assembly,
  penCount,
  undoPen,
  finishPen,
  reset,
}: Props) {
  return (
    <div className="hint">
      {pickMode === 'symmetry'
        ? 'Щёлкните точку относительности симметрии · Esc — отмена'
        : pickMode === 'refEdge'
          ? 'Щёлкните по трубе для выбора грани перемещения · Esc — отмена'
          : pickMode === 'plateLines'
            ? 'Щёлкните линии или контуры рамы для заполнения пластиной · ПКМ / Esc — готово'
            : pickMode === 'linkObject'
              ? 'Щёлкните целевой объект или линию рамы для магнитной привязки · ПКМ / Esc — отмена'
              : pickMode === 'linkObjectKeepPos'
                ? 'Щёлкните целевой объект для закрепления без сдвига · ПКМ / Esc — отмена'
                : status ||
                  (tool === 'pen'
                    ? pendingRouteName !== undefined
                      ? 'Трасса «' + pendingRouteName + '» · Щёлкайте точки · Enter — готово · Esc — отмена'
                      : 'Щелчок — угол · Потяните для изгиба'
                    : tool === 'place' && placingName !== undefined
                      ? 'Поставить «' + placingName + '» · Щёлкните в сцене · Esc — отмена'
                      : tool !== 'select'
                        ? 'Укажите начало'
                        : showLines && !selection
                          ? snap
                            ? 'Белые точки — узлы · Зелёные — общие узлы · Shift — без привязки'
                            : 'Привязка выключена · S — включить'
                          : assembly
                            ? `Сборка · Шаг ${assembly.current}/${assembly.total}: «${assembly.name}» · Пробел — отметить и далее · ←/→ — шаги`
                            : selection
                              ? 'G — сдвиг · R — поворот · Shift — мультивыбор'
                              : hasItems
                                ? 'ПКМ — орбита · СКМ — панорама · F — вписать'
                                : 'Начните с инструмента «Линия», «Безье» или «Добавить»')}
      {tool === 'pen' && penCount > 0 && (
        <>
          <button title="Убрать последний узел · Backspace" onClick={undoPen}>
            <Undo2 />
          </button>
          <button className="pen-finish" disabled={penCount < 2} onClick={finishPen}>
            Готово ↵
          </button>
        </>
      )}
      {tool !== 'select' && (
        <button title="Отменить · Esc" onClick={reset}>
          <X />
        </button>
      )}
    </div>
  )
}
