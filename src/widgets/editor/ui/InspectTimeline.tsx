import type { CSSProperties } from 'react'
import { Bookmark, Pause, Play, SkipBack, StepBack, StepForward } from 'lucide-react'
import { fmt } from '@/entities/project'
import {
  KINEMATICS_DURATION_S,
  SECTION_DURATION_S,
  sectionOffsetFromT,
  type KinematicsMarker,
  type KinematicsTelemetry,
  type KinematicsTrack,
  type SectionConfig,
} from '@/features/inspect-project'

import type { TimelineSpeed } from '@/features/inspect-project'

type InspectTimelineProps = {
  mode: 'section' | 'kinematics'
  t: number
  playing: boolean
  speed: TimelineSpeed
  section: SectionConfig
  sectionBounds: { min: number; max: number }
  kinTrack: KinematicsTrack
  kinTelemetry: KinematicsTelemetry[]
  kinMarkers: KinematicsMarker[]
  bookmarks: number[]
  onTogglePlay: () => void
  onScrub: (t: number) => void
  onStep: (deltaT: number) => void
  onResetStart: () => void
  onSpeedChange: (speed: TimelineSpeed) => void
  onKinTrackChange: (track: KinematicsTrack) => void
  onToggleBookmark: () => void
  onRemoveBookmark: (t: number) => void
}

const SPEEDS: readonly TimelineSpeed[] = [0.25, 0.5, 1, 2]
const TRACKS: ReadonlyArray<{ id: KinematicsTrack; label: string }> = [
  { id: 'wave', label: 'Волна' },
  { id: 'bump', label: 'Сжатие' },
  { id: 'diagonal', label: 'Диагоналка' },
  { id: 'roll', label: 'Крен' },
]
const RULER_STOPS = [0, 0.25, 0.5, 0.75, 1] as const

export function InspectTimeline({
  mode,
  t,
  playing,
  speed,
  section,
  sectionBounds,
  kinTrack,
  kinTelemetry,
  kinMarkers,
  bookmarks,
  onTogglePlay,
  onScrub,
  onStep,
  onResetStart,
  onSpeedChange,
  onKinTrackChange,
  onToggleBookmark,
  onRemoveBookmark,
}: InspectTimelineProps) {
  const clampedT = Math.max(0, Math.min(1, t))
  const sliderVal = Math.round(clampedT * 1000)
  const pctNum = clampedT * 100
  const pctStr = `${pctNum.toFixed(2)}%`
  const duration = mode === 'section' ? SECTION_DURATION_S : KINEMATICS_DURATION_S
  const curSec = clampedT * duration
  const hasBottomOut = mode === 'kinematics' && kinTelemetry.some((item) => item.bottomedOut)
  const hasBookmarkHere = bookmarks.some((bt) => Math.abs(bt - clampedT) <= 0.008)

  const rangeStyle = {
    '--control-value': sliderVal,
    '--attr-min': 0,
    '--attr-max': 1000,
    '--tl-pct': pctStr,
  } as CSSProperties

  const valueText =
    mode === 'section'
      ? `Срез ${section.axis}: ${section.offset >= 0 ? '+' : ''}${fmt(section.offset)} мм (${Math.round(pctNum)}%)`
      : `${fmt(curSec)} с из ${fmt(duration)} с (${Math.round(pctNum)}%)`

  return (
    <div className="inspect-timeline" role="region" aria-label="Таймлайн инспекции">
      <div className="inspect-tl-top">
        <div className="inspect-tl-transport">
          <button
            type="button"
            aria-label="В начало таймлайна"
            title="В начало"
            onClick={onResetStart}
          >
            <SkipBack size={14} />
          </button>
          <button
            type="button"
            aria-label="Шаг назад"
            title="Шаг назад (←)"
            onClick={() => onStep(-0.01)}
          >
            <StepBack size={14} />
          </button>
          <button
            type="button"
            className={'tl-play' + (playing ? ' on' : '')}
            aria-label={playing ? 'Пауза' : 'Воспроизвести'}
            title="Старт / пауза (Пробел)"
            onClick={onTogglePlay}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            aria-label="Шаг вперёд"
            title="Шаг вперёд (→)"
            onClick={() => onStep(0.01)}
          >
            <StepForward size={14} />
          </button>
        </div>

        <div className="inspect-tl-mode">
          {mode === 'section' ? (
            <div className="inspect-tl-status">
              <span className="tl-axis">Срез {section.axis}</span>
              <span className={'tl-state-badge' + (section.enabled ? ' on' : '')}>
                {section.enabled ? 'Активен' : 'Выкл'}
              </span>
              <b className="tl-coord">
                {section.offset >= 0 ? '+' : ''}
                {fmt(section.offset)} мм
              </b>
            </div>
          ) : (
            <div className="inspect-tl-seg" role="group" aria-label="Сценарий кинематики">
              {TRACKS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  className={kinTrack === tr.id ? 'on' : ''}
                  onClick={() => onKinTrackChange(tr.id)}
                >
                  {tr.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="inspect-tl-meta">
          {hasBottomOut && <span className="inspect-warn">Пробой!</span>}
          <span className="inspect-tl-time">
            {fmt(curSec)} / {fmt(duration)} с · {Math.round(pctNum)}%
          </span>
          <button
            type="button"
            className={'tl-bookmark-btn' + (hasBookmarkHere ? ' on' : '')}
            aria-label="Зафиксировать момент"
            title="Поставить / убрать метку момента"
            onClick={onToggleBookmark}
          >
            <Bookmark size={13} />
          </button>
          <div className="inspect-tl-seg" role="group" aria-label="Скорость воспроизведения">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={speed === sp ? 'on' : ''}
                onClick={() => onSpeedChange(sp)}
              >
                {sp}×
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="inspect-tl-scrubber">
        <div className="inspect-tl-track-wrap">
          <input
            type="range"
            className="inspect-tl-range"
            aria-label={mode === 'section' ? 'Таймлайн плоскости сечения' : 'Таймлайн кинематики'}
            aria-valuetext={valueText}
            min={0}
            max={1000}
            step={1}
            value={sliderVal}
            style={rangeStyle}
            onChange={(e) => onScrub(Number(e.target.value) / 1000)}
          />
          <div className="inspect-tl-markers">
            {mode === 'kinematics' &&
              kinMarkers.map((m, idx) => (
                <button
                  key={`${m.t}-${idx}`}
                  type="button"
                  className="tl-marker danger"
                  style={{ left: `${m.t * 100}%` }}
                  title={m.label}
                  aria-label={m.label}
                  onClick={() => onScrub(m.t)}
                />
              ))}
            {bookmarks.map((bt, idx) => (
              <button
                key={`bm-${bt}-${idx}`}
                type="button"
                className="tl-marker pin"
                style={{ left: `${bt * 100}%` }}
                title={`Метка ${Math.round(bt * 100)}% · клик — перейти, ПКМ — удалить`}
                aria-label={`Перейти к метке ${Math.round(bt * 100)}%`}
                onClick={() => onScrub(bt)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  onRemoveBookmark(bt)
                }}
              />
            ))}
          </div>
        </div>
        <div className="inspect-tl-ruler" aria-hidden="true">
          {RULER_STOPS.map((stop) => {
            if (mode === 'section') {
              const mm = sectionOffsetFromT(stop, sectionBounds.min, sectionBounds.max)
              const suffix = stop === 0.5 || stop === 1 ? ' мм' : ''
              return (
                <span key={stop}>
                  {mm >= 0 ? '+' : ''}{fmt(mm)}
                  {suffix}
                </span>
              )
            }
            const sec = fmt(stop * KINEMATICS_DURATION_S)
            return <span key={stop}>{sec} с</span>
          })}
        </div>
      </div>
    </div>
  )
}
