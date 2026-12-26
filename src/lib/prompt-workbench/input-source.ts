import type {InputSource} from './types'

/** 用于原生 select 的稳定编码：custom / chapter:<chapterId|current>:<body|outline> / node:<id> */
export function encodeInputSource(source: InputSource): string {
    if (source.type === 'custom') return 'custom'
    if (source.type === 'chapter') return `chapter:${source.chapterId}:${source.field}`
    return `node:${source.nodeId}`
}

export function decodeInputSource(value: string): InputSource | null {
    if (value === 'custom') return {type: 'custom'}
    if (value.startsWith('chapter:')) {
        const [, chapterId, field] = value.split(':')
        if (!chapterId || (field !== 'body' && field !== 'outline')) return null
        return {type: 'chapter', chapterId, field}
    }
    if (value.startsWith('node:')) {
        const nodeId = value.slice('node:'.length)
        return nodeId ? {type: 'node', nodeId} : null
    }
    return null
}
