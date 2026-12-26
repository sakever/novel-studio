import type {JsonFieldNode} from './types'
import type {
    AssemblyResult,
    AssemblyWarning,
    BuildPromptInput,
    InputRuntime,
    InputSource,
    ManifestEntry,
    ManifestSource,
    MaterialNode,
    PromptBlock,
} from './types'
import {childrenByParent, computeEffectiveSelection, indexNodes} from './selection'

function fieldTypeLabel(field: JsonFieldNode): string {
    if (field.type === 'text') return 'string（长文本）'
    if (field.type === 'object') return 'object'
    if (field.type === 'array') return field.children.length ? 'array<object>' : 'array'
    return field.type
}

/** 生成 JSON 输出契约文本，客户端与服务端/测试共用。 */
export function renderJsonContract(schema: JsonFieldNode, titleFieldKey: string | null): string {
    const rootArray = schema.type === 'array'
    const lines: string[] = [
        '【输出格式要求】',
        rootArray
            ? '只输出一个 JSON 数组（每个元素是一个对象），不要输出解释、标题或 Markdown 代码围栏。字段如下：'
            : '只输出一个 JSON 对象，不要输出解释、标题或 Markdown 代码围栏。字段如下：',
    ]
    const walk = (fields: JsonFieldNode[], depth: number) => {
        for (const field of fields) {
            const required = field.required ? '必填' : '选填'
            const description = field.description.trim()
            lines.push(`${'  '.repeat(depth)}- ${field.key}（${fieldTypeLabel(field)}，${required}）${description ? `：${description}` : ''}`)
            if (field.children.length) walk(field.children, depth + 1)
        }
    }
    walk(schema.children, 0)
    lines.push(titleFieldKey
        ? `节点标题字段：${titleFieldKey}（保存为新节点时用作节点标题）。`
        : '节点标题：优先使用 name 或 title 字段，其次使用第一个文本字段；都没有时使用节点标签。')
    return lines.join('\n')
}

function normalizeKinds(kinds: string[]): Set<string> {
    return new Set(kinds.map(kind => kind.trim()).filter(Boolean))
}

function resolveInputContent(
    block: Extract<PromptBlock, {type: 'input'}>,
    runtime: InputRuntime,
    context: {
        nodesById: Map<string, MaterialNode>
        chapters: BuildPromptInput['chapters']
        currentChapterId: string | null
    },
): {content: string; missing?: string} {
    const source: InputSource = runtime.source
    if (source.type === 'custom') return {content: runtime.customText}
    if (source.type === 'chapter') {
        const chapterId = source.chapterId === 'current' ? context.currentChapterId : source.chapterId
        if (!chapterId) return {content: '', missing: '当前没有可用章节'}
        const chapter = context.chapters.find(item => item.id === chapterId)
        if (!chapter) return {content: '', missing: '引用的章节不存在'}
        return {content: source.field === 'outline' ? chapter.outline : chapter.body}
    }
    const node = context.nodesById.get(source.nodeId)
    if (!node) return {content: '', missing: '引用的素材节点不存在'}
    return {content: node.content}
}

function blockTitle(block: PromptBlock, index: number): string {
    if (block.title.trim()) return block.title.trim()
    if (block.type === 'text') return `文本块 ${index + 1}`
    if (block.type === 'material') return `素材块 ${index + 1}`
    return `输入块 ${index + 1}`
}

/**
 * 确定性组装提示词，并生成逐块清单、来源路径与警告。
 * 不发起任何网络请求，不依赖 DOM。
 */
export function buildPrompt(input: BuildPromptInput): AssemblyResult {
    const {nodes, template, selection, inputs, chapters, currentChapterId} = input
    const nodesById = indexNodes(nodes)
    const children = childrenByParent(nodes)
    const {effective, ordered} = computeEffectiveSelection(nodes, selection)
    const warnings: AssemblyWarning[] = []

    const pathCache = new Map<string, string>()
    const pathOf = (nodeId: string): string => {
        const cached = pathCache.get(nodeId)
        if (cached !== undefined) return cached
        const titles: string[] = []
        const seen = new Set<string>()
        let current = nodesById.get(nodeId)
        while (current && !seen.has(current.id)) {
            seen.add(current.id)
            titles.push(current.title || '（未命名）')
            current = current.parent_id ? nodesById.get(current.parent_id) : undefined
        }
        const path = titles.reverse().join(' / ') || '（未命名）'
        pathCache.set(nodeId, path)
        return path
    }

    const includedIds = new Set(ordered.filter(node => effective[node.id] === 'include').map(node => node.id))
    const renderRoots = ordered.filter(node => includedIds.has(node.id)
        && (!node.parent_id || !includedIds.has(node.parent_id)))

    const subtreeMatchesKinds = (rootId: string, kinds: Set<string>): boolean => {
        const stack = [rootId]
        while (stack.length) {
            const id = stack.pop() as string
            const node = nodesById.get(id)
            if (node && includedIds.has(id) && kinds.has(node.kind.trim())) return true
            for (const child of children.get(id) || []) {
                if (includedIds.has(child.id)) stack.push(child.id)
            }
        }
        return false
    }

    const assignments = new Map<number, MaterialNode[]>()
    const unmatchedNodeIds: string[] = []
    const materialBlocks = template.blocks
        .map((block, index) => ({block, index}))
        .filter(item => item.block.type === 'material')
    for (const root of renderRoots) {
        const matched = materialBlocks.find(({block}) => {
            if (block.type !== 'material') return false
            const kinds = normalizeKinds(block.kinds)
            return kinds.size === 0 || subtreeMatchesKinds(root.id, kinds)
        })
        if (!matched) {
            unmatchedNodeIds.push(root.id)
            warnings.push({
                code: 'material_unmatched',
                message: `已选素材「${pathOf(root.id)}」未匹配任何素材块，未拼入提示词`,
                nodeId: root.id,
            })
        } else {
            const bucket = assignments.get(matched.index)
            if (bucket) bucket.push(root)
            else assignments.set(matched.index, [root])
        }
    }

    const renderRoot = (root: MaterialNode, depth = 0): {text: string; sources: ManifestSource[]; count: number} => {
        const node = nodesById.get(root.id) as MaterialNode
        const title = node.title.trim() || '（未命名）'
        const heading = `${'#'.repeat(Math.min(5, 2 + depth))} ${title}`
        const content = node.content.trim()
        const selfText = content ? `${heading}\n${content}` : heading
        const sources: ManifestSource[] = [{
            nodeId: node.id,
            path: pathOf(node.id),
            title,
            charCount: content.length,
        }]
        let count = 1
        const parts = [selfText]
        for (const child of children.get(node.id) || []) {
            if (!includedIds.has(child.id)) continue
            const rendered = renderRoot(child, depth + 1)
            parts.push(rendered.text)
            sources.push(...rendered.sources)
            count += rendered.count
        }
        return {text: parts.join('\n\n'), sources, count}
    }

    const entries: ManifestEntry[] = []
    let includedNodes = 0

    template.blocks.forEach((block, index) => {
        const title = blockTitle(block, index)
        if (block.type === 'text') {
            const text = block.text.trim()
            if (!text) {
                entries.push({
                    blockId: block.id, blockType: 'text', title, included: false,
                    charCount: 0, text: '', note: '文本为空，已跳过',
                })
                warnings.push({code: 'empty_text_block', message: `文本块「${title}」为空，已跳过`, blockId: block.id})
                return
            }
            entries.push({
                blockId: block.id, blockType: 'text', title, included: true,
                charCount: text.length, text,
            })
            return
        }

        if (block.type === 'material') {
            const roots = assignments.get(index) || []
            if (!roots.length) {
                entries.push({
                    blockId: block.id, blockType: 'material', title, included: false,
                    charCount: 0, text: '', note: '本次没有拼入素材', sources: [],
                })
                warnings.push({code: 'empty_material_block', message: `素材块「${title}」本次没有拼入素材`, blockId: block.id})
                return
            }
            const parts: string[] = []
            const sources: ManifestSource[] = []
            for (const root of roots) {
                const rendered = renderRoot(root)
                parts.push(rendered.text)
                sources.push(...rendered.sources)
                includedNodes += rendered.count
            }
            const wrapper = block.text.trim()
            const body = parts.join('\n\n')
            const text = wrapper ? `${wrapper}\n\n${body}` : body
            entries.push({
                blockId: block.id, blockType: 'material', title, included: true,
                charCount: text.length, text, sources,
            })
            return
        }

        if (block.type === 'input') {
            const runtime: InputRuntime = inputs[block.key] ?? {source: block.defaultSource, customText: ''}
            const resolved = resolveInputContent(block, runtime, {nodesById, chapters, currentChapterId})
            const content = resolved.content.trim()
            if (!content) {
                const missing = resolved.missing
                const note = missing ? `${missing}，已跳过` : '输入为空，已跳过'
                entries.push({
                    blockId: block.id, blockType: 'input', title, included: false,
                    charCount: 0, text: '', note,
                })
                warnings.push({
                    code: missing ? 'input_missing' : 'empty_input',
                    message: `输入块「${title}」${missing ? `${missing}，已跳过` : '为空，已跳过'}`,
                    blockId: block.id,
                })
                return
            }
            const wrapper = block.text.trim()
            const text = wrapper ? `${wrapper}\n\n${content}` : content
            entries.push({
                blockId: block.id, blockType: 'input', title, included: true,
                charCount: text.length, text,
            })
            return
        }
    })

    const outputInstruction = template.output_instruction.trim()
    if (outputInstruction) {
        entries.push({
            blockId: 'output-instruction',
            blockType: 'output-instruction',
            title: '输出补充指令',
            included: true,
            charCount: outputInstruction.length,
            text: outputInstruction,
        })
    }

    if (template.output_mode === 'json' && template.schema) {
        const contract = renderJsonContract(template.schema, template.title_field_key).trim()
        if (contract) {
            entries.push({
                blockId: 'output-contract',
                blockType: 'output-contract',
                title: 'JSON 输出契约',
                included: true,
                charCount: contract.length,
                text: contract,
            })
        }
    }

    const prompt = entries
        .filter(entry => entry.included && entry.text)
        .map(entry => entry.text)
        .join('\n\n')

    return {
        prompt,
        entries,
        unmatchedNodeIds,
        warnings,
        stats: {
            chars: prompt.length,
            includedNodes,
            blocks: entries.filter(entry => entry.included && entry.text).length,
        },
    }
}
