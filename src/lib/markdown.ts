export type MarkdownBlock =
    | { type: 'p'; text: string }
    | { type: 'ul' | 'ol'; items: string[] }

export type MarkdownSection = { title: string; blocks: MarkdownBlock[] }

/** 轻量 Markdown 解析：支持 #/##/### 标题、无序/有序列表与段落，足够渲染方法指导与人物档案。 */
export function parseMarkdownSections(content: string, options: { skipFirstH1?: string } = {}): MarkdownSection[] {
    const text = content.replace(/\r\n?/g, '\n')
    const sections: MarkdownSection[] = []
    let current: MarkdownSection | null = null
    let paragraph: string[] = []
    let list: { type: 'ul' | 'ol'; items: string[] } | null = null

    const ensureSection = () => {
        if (!current) {
            current = {title: '', blocks: []}
            sections.push(current)
        }
        return current
    }
    const flushParagraph = () => {
        if (!paragraph.length) return
        ensureSection().blocks.push({type: 'p', text: paragraph.join('\n')})
        paragraph = []
    }
    const flushList = () => {
        if (!list) return
        ensureSection().blocks.push(list)
        list = null
    }
    const flush = () => {
        flushParagraph()
        flushList()
    }

    for (const raw of text.split('\n')) {
        const line = raw.trimEnd()
        const heading = line.match(/^(#{1,3})\s+(.+?)\s*$/)
        if (heading) {
            flush()
            const title = heading[2].replace(/^\*\*(.+)\*\*$/, '$1').trim()
            if (heading[1].length === 1 && options.skipFirstH1 && title === options.skipFirstH1.trim()) {
                current = {title: '', blocks: []}
                sections.push(current)
            } else {
                current = {title, blocks: []}
                sections.push(current)
            }
            continue
        }
        if (!line.trim()) {
            flushParagraph()
            flushList()
            continue
        }
        ensureSection()
        const unordered = line.match(/^\s*[-*]\s+(.+)$/)
        const ordered = line.match(/^\s*\d+[.)、]\s*(.+)$/)
        if (unordered || ordered) {
            flushParagraph()
            const type = unordered ? 'ul' : 'ol'
            if (!list || list.type !== type) {
                flushList()
                list = {type, items: []}
            }
            list.items.push((unordered ? unordered[1] : ordered![1]).trim())
            continue
        }
        flushList()
        paragraph.push(line.trim())
    }
    flush()

    return sections.filter(section => section.title || section.blocks.length > 0)
}
