import { defaults, dimensions, type Foot, type Measurements } from './fit'

export type FitSettings = {
  measures: Measurements; seat: string; pedal: string; steering: string; foot: Foot; pedalTravel: number | null
}
export const initialSettings: FitSettings = {
  measures: defaults, seat: '', pedal: '', steering: '', foot: 'right', pedalTravel: null,
}

export function readFitSettings(raw: string | null): FitSettings {
  if (!raw) return initialSettings
  try {
    const data = JSON.parse(raw)
    const measures = { ...defaults }
    for (const [key, , , min, max] of dimensions) {
      const value = data.measures?.[key]
      if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) measures[key] = value
    }
    const id = (value: unknown) => typeof value === 'string' && value.length < 180 ? value : ''
    return { measures, seat: id(data.seat), pedal: id(data.pedal), steering: id(data.steering),
      foot: data.foot === 'left' ? 'left' : 'right',
      pedalTravel: typeof data.pedalTravel === 'number' && data.pedalTravel >= 0.1 && data.pedalTravel <= 70 ? data.pedalTravel : null }
  } catch { return initialSettings }
}
