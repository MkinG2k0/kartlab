import { Pause, Play, RotateCcw } from 'lucide-react'
import { fmt, type Project } from '@/entities/project'
import type {
  CornerKey,
  KinematicsConfig,
  KinematicsTelemetry,
  SuspensionSummary,
} from '@/features/inspect-project'
import { Num } from './EditorFields'
import { EditorFrontClearance } from './EditorFrontClearance'

type Props = {
  sourceProject: Project
  kinematics: KinematicsConfig
  suspension: Pick<SuspensionSummary, 'hasFront' | 'hasRearIndep' | 'hasRearSwingarm'>
  telemetry: readonly KinematicsTelemetry[]
  playing: boolean
  changeBump: (corner: CornerKey | 'swingarm', bump: number) => void
  linkAxle: (axle: 'front' | 'rear', linked: boolean) => void
  applyPreset: (preset: KinematicsPreset) => void
  togglePlay: () => void
  reset: () => void
  close?: () => void
}

export type KinematicsPreset = 'bump' | 'diagonal' | 'roll'

type BumpFieldProps = {
  label: string
  rangeLabel: string
  value: number
  addTopMargin?: boolean
  change: (bump: number) => void
}

function BumpField({ label, rangeLabel, value, addTopMargin, change }: BumpFieldProps) {
  return (
    <div className={'param-field' + (addTopMargin ? ' mt-2' : '')}>
      <Num
        label={label}
        unit="мм"
        value={value}
        set={(bump) => change(Math.max(-140, Math.min(180, bump)))}
      />
      <input
        type="range"
        className="param-range"
        aria-label={rangeLabel}
        min={-120}
        max={160}
        step={2}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </div>
  )
}

function SuspensionTelemetry({ rows }: { rows: readonly KinematicsTelemetry[] }) {
  if (!rows.length) return null
  return (
    <div className="inspect-telemetry mt-2">
      {rows.map((metric) => (
        <div key={metric.key} className="inspect-tel-row">
          <span>
            {metric.label}
            {metric.attachedNames?.length ? (
              <span
                style={{
                  display: 'block',
                  fontSize: '10px',
                  opacity: 0.72,
                  fontWeight: 400,
                  lineHeight: 1.25,
                }}
              >
                С подвеской: {metric.attachedNames.join(', ')}
              </span>
            ) : null}
          </span>
          <b>
            {metric.armAngleDeg >= 0 ? '+' : ''}
            {fmt(metric.armAngleDeg)}°
            {metric.shockDeltaMm !== undefined && (
              <>
                {' '}
                · Аморт: {metric.shockDeltaMm >= 0 ? '+' : ''}
                {fmt(metric.shockDeltaMm)} мм
              </>
            )}
          </b>
          {metric.bottomedOut && <em className="inspect-warn">Пробой!</em>}
        </div>
      ))}
    </div>
  )
}

export function EditorKinematicsPanel({
  sourceProject,
  kinematics,
  suspension,
  telemetry,
  playing,
  changeBump,
  linkAxle,
  applyPreset,
  togglePlay,
  reset,
  close,
}: Props) {
  return (
    <div className="inspect-body">
      <p className="inspect-note">
        Тяните любое колесо вверх/вниз в 3D или ползунки — геометрия проекта не меняется.
      </p>
      {suspension.hasFront && (
        <>
          <BumpField
            label="Перед лев."
            rangeLabel="Перед лев. ход"
            value={kinematics.frontLeft}
            change={(bump) => changeBump('frontLeft', bump)}
          />
          <BumpField
            label="Перед прав."
            rangeLabel="Перед прав. ход"
            value={kinematics.frontRight}
            change={(bump) => changeBump('frontRight', bump)}
          />
          <label className="inspect-check">
            <input
              type="checkbox"
              checked={kinematics.linkFront}
              onChange={(e) => linkAxle('front', e.target.checked)}
            />
            <span>Связать переднюю ось</span>
          </label>
        </>
      )}
      {suspension.hasRearIndep ? (
        <>
          <BumpField
            label="Зад лев."
            rangeLabel="Зад лев. ход"
            addTopMargin
            value={kinematics.rearLeft}
            change={(bump) => changeBump('rearLeft', bump)}
          />
          <BumpField
            label="Зад прав."
            rangeLabel="Зад прав. ход"
            value={kinematics.rearRight}
            change={(bump) => changeBump('rearRight', bump)}
          />
          <label className="inspect-check">
            <input
              type="checkbox"
              checked={kinematics.linkRear}
              onChange={(e) => linkAxle('rear', e.target.checked)}
            />
            <span>Связать заднюю ось</span>
          </label>
        </>
      ) : suspension.hasRearSwingarm ? (
        <BumpField
          label="Задний маятник Z"
          rangeLabel="Задний маятник ход"
          addTopMargin
          value={kinematics.rearLeft}
          change={(bump) => changeBump('swingarm', bump)}
        />
      ) : (
        <p className="inspect-note mt-2">Задняя ось жёсткая (для хода добавьте маятник или IRS-рычаги).</p>
      )}

      <div className="inspect-presets mt-2">
        <button type="button" onClick={() => applyPreset('bump')}>
          Сжатие
        </button>
        <button type="button" onClick={() => applyPreset('diagonal')}>
          Диагоналка
        </button>
        <button type="button" onClick={() => applyPreset('roll')}>
          Крен
        </button>
        <button type="button" className={playing ? 'on' : ''} onClick={togglePlay}>
          {playing ? <Pause size={12} /> : <Play size={12} />}
          Ход
        </button>
      </div>

      <SuspensionTelemetry rows={telemetry} />
      <EditorFrontClearance project={sourceProject} />
      <div className="inspect-actions mt-2">
        <button type="button" className="btn" onClick={reset}>
          <RotateCcw size={13} />
          Сброс 0
        </button>
        {close && <button type="button" className="btn primary" onClick={close}>
          Готово
        </button>}
      </div>
    </div>
  )
}
