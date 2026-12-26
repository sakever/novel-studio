/** 章节展示名：标题已包含「第 N 章」时不重复拼接。 */
export function chapterDisplayName(chapter: {number: number; title?: string | null}): string {
    const title = (chapter.title || '').trim()
    if (!title) return `第 ${chapter.number} 章`
    const prefixed = title.startsWith(`第 ${chapter.number} 章`) || title.startsWith(`第${chapter.number}章`)
    return prefixed ? title : `第 ${chapter.number} 章 ${title}`
}
