import type {Chapter} from '../types'
import type {InputSource} from './types'

/** 用于原生 select 的稳定编码：custom / chapter:<chapterId|current|previous>:<body|outline> / node:<id> */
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

/**
 * 解析章节引用：current 为当前章节，previous 为当前章节之前最近的一章（按章节号），
 * 其余按章节 id 精确匹配。无法定位时返回 undefined。
 */
export function resolveChapterRef(
    chapters: Chapter[],
    currentChapterId: string | null | undefined,
    ref: string,
): Chapter | undefined {
    if (ref === 'current') {
        return currentChapterId ? chapters.find(item => item.id === currentChapterId) : undefined
    }
    if (ref === 'previous') {
        const current = currentChapterId ? chapters.find(item => item.id === currentChapterId) : undefined
        if (!current) return undefined
        return chapters
            .filter(item => item.id !== current.id && item.number < current.number)
            .sort((a, b) => b.number - a.number)[0]
    }
    return chapters.find(item => item.id === ref)
}
