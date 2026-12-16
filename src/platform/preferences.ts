import { handheld } from './device.ts'
import { clamp } from '../core/math.ts'

export type Quality = 'low' | 'medium' | 'high'
export interface Preferences {
  quality: Quality
  zoom: number
  master: number
  effects: number
  music: number
  muted: boolean
  shake: boolean
  flash: boolean
  gore: boolean
  showFps: boolean
  showGuide: boolean
}

const key = 'afterline:settings-v1'

export const initialPreferences: Preferences = {
  quality: 'high', zoom: 1, master: .69, effects: .84, music: .48,
  muted: false, shake: true, flash: true, gore: true, showFps: false, showGuide: true,
}

export function readPreferences(): Preferences {
  const result = { ...initialPreferences }
  if (handheld()) result.quality = 'medium'
  try {
    const settings = JSON.parse(localStorage.getItem(key) || '{}')
    if (['low','medium','high'].includes(settings.quality)) result.quality = settings.quality
    for (const field of ['master','effects','music','zoom'] as const) {
      if (!Number.isFinite(settings[field])) continue
      result[field] = field === 'zoom' ? clamp(settings[field], .76, 1.45) : clamp(settings[field])
    }
    for (const field of ['muted','shake','flash','gore','showFps','showGuide'] as const) {
      if (typeof settings[field] === 'boolean') result[field] = settings[field]
    }
    if (!localStorage.getItem(key) && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      result.shake = result.flash = false
    }
  } catch { /* Restricted browser storage still permits playing with defaults. */ }
  return result
}

export function persistPreferences(settings: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

export function readRecords() {
  try {
    const json = JSON.parse(localStorage.getItem('afterline:records') || '{}')
    return {
      time: +json.time || 0, kills: +json.kills || 0,
      stages: Array.isArray(json.stages) ? json.stages.filter((x: unknown) => Number.isInteger(x)) as number[] : [],
    }
  } catch {
    return { time: 0, kills: 0, stages: [] as number[] }
  }
}

export function updateRecords(time: number, kills: number, stage?: number) {
  const records = readRecords()
  records.time = Math.max(time, records.time)
  records.kills = Math.max(kills, records.kills)
  if (stage !== undefined && !records.stages.includes(stage)) records.stages.push(stage)
  try { localStorage.setItem('afterline:records', JSON.stringify(records)) } catch { /* Best-effort scores. */ }
  return records
}
