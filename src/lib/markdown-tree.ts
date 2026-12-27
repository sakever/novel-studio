export type MarkdownTreeNode = {
    title: string
    content: string
    children: MarkdownTreeNode[]
}

/**
 * 按 Markdown 标题层级解析为嵌套树（## 背景 / ### 场地 / #### 后院）。
 * 每个节点的 content 只包含该标题后、下一个标题前的正文；父节点内容与子节点分开。
 * 用于人物/实体档案展示，以及把旧版世界观 Markdown 一次性拆分为结构化设定条目。
 */
export function parseMarkdownSections(text: string): {preamble: string; sections: MarkdownTreeNode[]} {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
    const headings: Array<{line: number; level: number; title: string}> = []
    lines.forEach((line, index) => {
        const match = line.match(/^(#{1,6})[ \t]+(.+?)\s*#*\s*$/)
        if (match) headings.push({line: index, level: match[1].length, title: match[2].trim()})
    })
    if (!headings.length) return {preamble: lines.join('\n').trim(), sections: []}

    const preamble = lines.slice(0, headings[0].line).join('\n').trim()
    const roots: MarkdownTreeNode[] = []
    const stack: Array<{level: number; node: MarkdownTreeNode}> = []
    headings.forEach((heading, index) => {
        const endLine = headings[index + 1]?.line ?? lines.length
        const content = lines.slice(heading.line + 1, endLine).join('\n').trim()
        const node: MarkdownTreeNode = {title: heading.title || '未命名小节', content, children: []}
        while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop()
        if (stack.length) stack[stack.length - 1].node.children.push(node)
        else roots.push(node)
        stack.push({level: heading.level, node})
    })
    return {preamble, sections: roots}
}
