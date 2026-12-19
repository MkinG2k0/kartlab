import { type CSSProperties } from 'react'
import { Check, RotateCcw, X } from 'lucide-react'
import { fmt } from '@/entities/project'
import { Num } from '../EditorFields'
import type { CornerAdjustment, CornerInspectorDraft } from './cornerInspectorDraft'

type Props = {
  filletDraft: CornerInspectorDraft
  updateCornerDraft: (patch: CornerAdjustment) => void
  applyFillet: () => void
  cancelFillet: () => void
  restoreExistingCorner: (partId: string, cornerId: string) => void
}

export function CornerDraftInspector({
  filletDraft,
  updateCornerDraft,
  applyFillet,
  cancelFillet,
  restoreExistingCorner,
}: Props) {
  const canFillet = filletDraft.filletInfo.maxRadius >= filletDraft.filletInfo.minRadius
  const canChamfer = Boolean(
    filletDraft.chamferInfo && filletDraft.chamferInfo.maxSetback >= filletDraft.chamferInfo.minSetback,
  )
  const canCut = Boolean(filletDraft.cutInfo && filletDraft.cutInfo.maxDepth >= filletDraft.cutInfo.minDepth)
  const modeTitle =
    filletDraft.mode === 'fillet'
      ? 'Скругление угла'
      : filletDraft.mode === 'chamfer'
        ? 'Фаска угла'
        : 'Обрезка выступа'
  const sliderMin =
    filletDraft.mode === 'fillet'
      ? filletDraft.filletInfo.minRadius
      : filletDraft.mode === 'chamfer'
        ? (filletDraft.chamferInfo?.minSetback ?? 1)
        : (filletDraft.cutInfo?.minDepth ?? 0.5)
  const sliderMax =
    filletDraft.mode === 'fillet'
      ? filletDraft.filletInfo.maxRadius
      : filletDraft.mode === 'chamfer'
        ? (filletDraft.chamferInfo?.maxSetback ?? 10)
        : (filletDraft.cutInfo?.maxDepth ?? 10)
  const sliderVal =
    filletDraft.mode === 'fillet'
      ? filletDraft.radius
      : filletDraft.mode === 'chamfer'
        ? filletDraft.setback
        : filletDraft.cutDepth
  const clampedVal = Math.min(sliderMax, Math.max(sliderMin, sliderVal))
  const pct = sliderMax > sliderMin ? ((clampedVal - sliderMin) / (sliderMax - sliderMin)) * 100 : 100
  const chamferBridgeLen = 2 * filletDraft.setback * Math.sin(((filletDraft.cornerDeg / 2) * Math.PI) / 180)
  const nodeOffset = filletDraft.cutInfo ? filletDraft.cutInfo.tipOffset - filletDraft.cutDepth : 0
  const setSize = (value: number) =>
    updateCornerDraft(
      filletDraft.mode === 'fillet'
        ? { radius: value }
        : filletDraft.mode === 'chamfer'
          ? { setback: value }
          : { cutDepth: value },
    )
  return (
    <div className="fillet-box">
      <div className="fillet-head">
        <b>{modeTitle}</b>
        <span>{fmt(filletDraft.cornerDeg, 1)}°</span>
      </div>
      <div className="switch wide fillet-mode-switch" role="group" aria-label="Режим обработки угла">
        <button
          type="button"
          className={filletDraft.mode === 'fillet' ? 'on' : ''}
          disabled={!canFillet}
          onClick={() => updateCornerDraft({ mode: 'fillet' })}
        >
          Скругл.
        </button>
        <button
          type="button"
          className={filletDraft.mode === 'chamfer' ? 'on' : ''}
          disabled={!canChamfer}
          onClick={() => updateCornerDraft({ mode: 'chamfer' })}
        >
          Фаска
        </button>
        <button
          type="button"
          className={filletDraft.mode === 'cut' ? 'on' : ''}
          disabled={!canCut}
          onClick={() => updateCornerDraft({ mode: 'cut' })}
        >
          Срез
        </button>
      </div>
      {filletDraft.peerName && <small className="param-hint">Объединено с «{filletDraft.peerName}»</small>}
      <div className="param-field">
        <Num
          label={
            filletDraft.mode === 'fillet'
              ? 'Радиус R'
              : filletDraft.mode === 'chamfer'
                ? 'Отступ D'
                : 'Глубина среза'
          }
          unit="мм"
          value={sliderVal}
          set={setSize}
        />
        <input
          type="range"
          className="param-range"
          aria-label="Параметр угла ползунок"
          min={sliderMin}
          max={sliderMax}
          step={0.5}
          value={clampedVal}
          style={{ '--pct': pct + '%' } as CSSProperties}
          onChange={(e) => setSize(Number(e.target.value))}
        />
        <small className="param-hint">
          {filletDraft.mode === 'fillet'
            ? `Прямые участки сохраняются · R ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
            : filletDraft.mode === 'chamfer'
              ? `Перемычка ≈ ${fmt(chamferBridgeLen, 1)} мм · D ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
              : Math.abs(nodeOffset) < 0.25
                ? `Срез по центру узла · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                : nodeOffset > 0
                  ? `До узла ${fmt(nodeOffset, 1)} мм · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`
                  : `За узлом ${fmt(-nodeOffset, 1)} мм · ${fmt(sliderMin, 1)}…${fmt(sliderMax, 1)} мм`}
        </small>
      </div>
      {filletDraft.mode === 'cut' && (
        <div className="switch wide" role="group" aria-label="Торец среза">
          <button
            type="button"
            className={!filletDraft.cutCap ? 'on' : ''}
            onClick={() => updateCornerDraft({ cutCap: false })}
          >
            Полый срез
          </button>
          <button
            type="button"
            className={filletDraft.cutCap ? 'on' : ''}
            onClick={() => updateCornerDraft({ cutCap: true })}
          >
            С заглушкой
          </button>
        </div>
      )}
      <div className="fillet-actions">
        <button className="btn primary" onClick={applyFillet}>
          <Check />
          Применить
        </button>
        <button className="btn" onClick={() => cancelFillet()}>
          <X />
          Отмена
        </button>
      </div>
      {filletDraft.isEditingExisting && (
        <button
          type="button"
          className="btn wide"
          onClick={() => restoreExistingCorner(filletDraft.partId, filletDraft.cornerId)}
        >
          <RotateCcw />
          Восстановить острый угол
        </button>
      )}
    </div>
  )
}
