import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type {Outline, StateRow} from './types'

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export const formatNumber = (n = 0) => n.toLocaleString('zh-CN')

/** ISO 时间 → "MM-DD HH:mm"，解析失败时原样返回 */
export const formatDateTime = (value = '') => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const rowsFromState = (state: unknown): StateRow[] =>
    Object.entries((state as Record<string, unknown>) || {}).map(([key, value]) => ({
        key,
        value: value == null ? '' : String(value)
    }))

export const stateFromRows = (rows: StateRow[]): Record<string, string> => {
    const out: Record<string, string> = {}
    rows.forEach(r => {
        const key = r.key.trim();
        if (key) out[key] = r.value.trim()
    })
    return out
}

export function parseOutline(value: string): Outline | undefined {
    try {
        const data = JSON.parse(value)
        if (typeof data?.goal === 'string' && typeof data.ending === 'string' && Array.isArray(data.beats) && data.beats.every((beat: unknown) => typeof beat === 'string')) return data
    } catch { /* 旧章纲可能是自由文本 */ }
}
