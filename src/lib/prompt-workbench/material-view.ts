import type {Methodology, Memory, Project} from '../types'
import type {MaterialNode, MaterialSourceInfo} from './types'

export type MarkdownSection = {
    title: string
    content: string
    children: MarkdownSection[]
}

/**
 * 按 Markdown 标题层级解析为树（## 背景 / ### 场地 / #### 后院）。
 * 每个节点的 content 只包含该标题后、下一个标题前的正文；父节点内容与子节点分开。
 */
export function parseMarkdownSections(text: string): {preamble: string; sections: MarkdownSection[]} {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
    const headings: Array<{line: number; level: number; title: string}> = []
    lines.forEach((line, index) => {
        const match = line.match(/^(#{1,6})[ \t]+(.+?)\s*#*\s*$/)
        if (match) headings.push({line: index, level: match[1].length, title: match[2].trim()})
    })
    if (!headings.length) return {preamble: lines.join('\n').trim(), sections: []}

    const preamble = lines.slice(0, headings[0].line).join('\n').trim()
    const roots: MarkdownSection[] = []
    const stack: Array<{level: number; node: MarkdownSection}> = []
    headings.forEach((heading, index) => {
        const endLine = headings[index + 1]?.line ?? lines.length
        const content = lines.slice(heading.line + 1, endLine).join('\n').trim()
        const node: MarkdownSection = {title: heading.title || '未命名小节', content, children: []}
        while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop()
        if (stack.length) stack[stack.length - 1].node.children.push(node)
        else roots.push(node)
        stack.push({level: heading.level, node})
    })
    return {preamble, sections: roots}
}

function truncate(text: string, max: number): string {
    const flat = String(text || '').replace(/\s+/g, ' ').trim()
    return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

function entityTypeLabel(raw: string): string {
    const labels: Record<string, string> = {item: '物品', location: '地点', faction: '势力', skill: '功法'}
    return labels[raw] || raw || '其他实体'
}

function foreshadowingStatus(raw: string): string {
    const labels: Record<string, string> = {open: '未回收', paid_off: '已回收', resolved: '已回收', abandoned: '已放弃'}
    return labels[raw] || raw || '未回收'
}

/**
 * 把项目已有领域数据直接映射成素材树视图，不维护独立素材库：
 * 世界观设定 / 人物与实体 / 记忆中心 / 写作方法库。
 */
export function buildMaterialView(input: {project: Project; memory: Memory; methodologies: Methodology[]}): MaterialNode[] {
    const {project, memory, methodologies} = input
    const nodes: MaterialNode[] = []
    let order = 0

    const add = (data: {
        id: string
        parent_id: string | null
        kind: string
        title: string
        content: string
        source?: MaterialSourceInfo
    }): MaterialNode => {
        const node: MaterialNode = {
            ...data,
            project_id: project.id,
            sort_order: order++,
            created_at: '',
            updated_at: '',
        }
        nodes.push(node)
        return node
    }

    const addMarkdownSections = (
        sections: MarkdownSection[],
        parentId: string,
        idPrefix: string,
        kind: string,
        source: MaterialSourceInfo,
    ) => {
        sections.forEach((section, index) => {
            const id = `${idPrefix}:${index}`
            add({id, parent_id: parentId, kind, title: section.title, content: section.content, source})
            if (section.children.length) addMarkdownSections(section.children, id, id, kind, source)
        })
    }

    // ---------- 世界观设定 ----------
    const premise = String(project.premise || '').trim()
    const worldBible = String(project.world_bible || '').trim()
    const storyOutline = String(project.story_outline || '').trim()
    const styleGuide = String(project.style_guide || '').trim()
    if (premise || worldBible || storyOutline || styleGuide) {
        const source: MaterialSourceInfo = {view: 'world', label: '打开世界观设定'}
        add({id: 'world:root', parent_id: null, kind: '设定', title: '世界观设定', content: '', source})
        if (premise) add({id: 'world:premise', parent_id: 'world:root', kind: '设定', title: '故事简介', content: premise, source})
        if (worldBible) {
            const parsed = parseMarkdownSections(worldBible)
            add({
                id: 'world:bible', parent_id: 'world:root', kind: '背景', title: '世界观规则',
                content: parsed.sections.length ? parsed.preamble : worldBible, source,
            })
            if (parsed.sections.length) addMarkdownSections(parsed.sections, 'world:bible', 'world:bible', '背景', source)
        }
        if (storyOutline) add({id: 'world:outline', parent_id: 'world:root', kind: '大纲', title: '全书大纲', content: storyOutline, source})
        if (styleGuide) add({id: 'world:style', parent_id: 'world:root', kind: '文风', title: '文风档案', content: styleGuide, source})
    }

    // ---------- 人物与实体 ----------
    const characters = memory.characters || []
    const entities = memory.entities || []
    if (characters.length || entities.length) {
        const rootSource: MaterialSourceInfo = {view: 'characters', label: '打开人物与实体'}
        add({id: 'people:root', parent_id: null, kind: '人物与实体', title: '人物与实体', content: '', source: rootSource})

        if (characters.length) {
            add({id: 'people:characters', parent_id: 'people:root', kind: '人物', title: '人物', content: '', source: rootSource})
            for (const character of characters) {
                const id = `character:${character.id}`
                const source: MaterialSourceInfo = {view: 'characters', label: '编辑人物档案'}
                const profile = String(character.profile || '')
                const parsed = parseMarkdownSections(profile)
                const role = String(character.role || '').trim()
                const aliases = Array.isArray((character as {aliases?: unknown}).aliases)
                    ? ((character as {aliases?: unknown[]}).aliases || []).map(String).filter(Boolean)
                    : []
                const intro = parsed.sections.length ? parsed.preamble : profile.trim()
                const content = [
                    role ? `身份：${role}` : '',
                    aliases.length ? `别名：${aliases.join('、')}` : '',
                    intro,
                ].filter(Boolean).join('\n\n')
                add({id, parent_id: 'people:characters', kind: '人物', title: character.name || '未命名人物', content, source})
                if (parsed.sections.length) addMarkdownSections(parsed.sections, id, id, '人物资料', source)

                const stateEntries = Object.entries(character.current_state || {})
                    .map(([key, value]) => [key, String(value ?? '').trim()] as const)
                    .filter(([key, value]) => key.trim() && value)
                if (stateEntries.length) {
                    const stateId = `${id}:state`
                    add({id: stateId, parent_id: id, kind: '状态', title: '当前状态', content: '', source})
                    for (const [key, value] of stateEntries) {
                        add({
                            id: `${stateId}:${encodeURIComponent(key)}`, parent_id: stateId,
                            kind: '状态', title: key, content: value, source,
                        })
                    }
                }
            }
        }

        if (entities.length) {
            add({id: 'people:entities', parent_id: 'people:root', kind: '实体', title: '实体', content: '', source: rootSource})
            const groups = new Map<string, typeof entities>()
            for (const entity of entities) {
                const key = String(entity.entity_type || 'other')
                const bucket = groups.get(key)
                if (bucket) bucket.push(entity)
                else groups.set(key, [entity])
            }
            for (const [rawType, list] of groups) {
                const typeLabel = entityTypeLabel(rawType)
                const groupId = `people:entities:${encodeURIComponent(rawType)}`
                add({id: groupId, parent_id: 'people:entities', kind: typeLabel, title: typeLabel, content: '', source: rootSource})
                for (const entity of list) {
                    const id = `entity:${entity.id}`
                    const source: MaterialSourceInfo = {view: 'characters', label: '编辑实体档案'}
                    const profile = String(entity.profile || '')
                    const parsed = parseMarkdownSections(profile)
                    const intro = parsed.sections.length ? parsed.preamble : profile.trim()
                    add({
                        id, parent_id: groupId, kind: typeLabel, title: entity.name || '未命名实体',
                        content: intro, source,
                    })
                    if (parsed.sections.length) addMarkdownSections(parsed.sections, id, id, '实体资料', source)
                    const stateEntries = Object.entries(entity.current_state || {})
                        .map(([key, value]) => [key, String(value ?? '').trim()] as const)
                        .filter(([key, value]) => key.trim() && value)
                    if (stateEntries.length) {
                        const stateId = `${id}:state`
                        add({id: stateId, parent_id: id, kind: '状态', title: '当前状态', content: '', source})
                        for (const [key, value] of stateEntries) {
                            add({
                                id: `${stateId}:${encodeURIComponent(key)}`, parent_id: stateId,
                                kind: '状态', title: key, content: value, source,
                            })
                        }
                    }
                }
            }
        }
    }

    // ---------- 记忆中心 ----------
    const events = memory.events || []
    const knowledge = memory.knowledge_changes || []
    const foreshadowings = memory.foreshadowings || []
    const summaries = memory.summaries || []
    if (events.length || knowledge.length || foreshadowings.length || summaries.length) {
        const source: MaterialSourceInfo = {view: 'memory', label: '打开记忆中心'}
        add({id: 'memory:root', parent_id: null, kind: '记忆', title: '记忆中心', content: '', source})

        if (summaries.length) {
            add({id: 'memory:summaries', parent_id: 'memory:root', kind: '摘要', title: '章节摘要', content: '', source})
            summaries.forEach((row: any, index: number) => {
                const chapterLabel = `第 ${row.number ?? '?'} 章 · ${row.title || '未命名章节'}`
                add({
                    id: `summary:${row.id || row.chapter_id || row.number || index}`,
                    parent_id: 'memory:summaries', kind: '摘要', title: chapterLabel,
                    content: String(row.summary || '').trim(), source,
                })
            })
        }

        if (events.length) {
            add({id: 'memory:events', parent_id: 'memory:root', kind: '事件', title: '事件', content: '', source})
            events.forEach((row: any, index: number) => {
                const description = String(row.description || '').trim()
                const title = truncate(description || row.event_type || '事件', 28) || `事件 ${index + 1}`
                const lines = [
                    description,
                    row.story_time ? `故事时间：${row.story_time}` : '',
                    row.chapter_number ? `来源：第 ${row.chapter_number} 章` : '',
                ].filter(Boolean)
                add({
                    id: `event:${row.id || index}`, parent_id: 'memory:events',
                    kind: '事件', title, content: lines.join('\n'), source,
                })
            })
        }

        if (knowledge.length) {
            add({id: 'memory:knowledge', parent_id: 'memory:root', kind: '知识', title: '人物认知', content: '', source})
            knowledge.forEach((row: any, index: number) => {
                const fact = String(row.fact || '').trim()
                const lines = [
                    `事实：${fact}`,
                    `来源：${row.source || '未记录'}`,
                    `确定度：${row.certainty || 'confirmed'}`,
                    row.chapter_number ? `来源章节：第 ${row.chapter_number} 章` : '',
                ].filter(Boolean)
                add({
                    id: `knowledge:${row.id || index}`, parent_id: 'memory:knowledge', kind: '知识',
                    title: `${row.character_name || '角色'} · ${truncate(fact, 22) || '认知'}`,
                    content: lines.join('\n'), source,
                })
            })
        }

        if (foreshadowings.length) {
            add({id: 'memory:foreshadowings', parent_id: 'memory:root', kind: '伏笔', title: '伏笔', content: '', source})
            foreshadowings.forEach((row: any, index: number) => {
                const lines = [
                    String(row.description || '').trim(),
                    row.planned_payoff ? `计划回收：${row.planned_payoff}` : '',
                    `状态：${foreshadowingStatus(String(row.status || ''))}`,
                    row.introduced_chapter ? `埋设章节：第 ${row.introduced_chapter} 章` : '',
                ].filter(Boolean)
                add({
                    id: `foreshadowing:${row.id || index}`, parent_id: 'memory:foreshadowings', kind: '伏笔',
                    title: row.label || `伏笔 ${index + 1}`, content: lines.join('\n'), source,
                })
            })
        }
    }

    // ---------- 写作方法库 ----------
    const enabledMethods = (methodologies || []).filter(method => method && method.enabled !== false && String(method.title || '').trim())
    if (enabledMethods.length) {
        const source: MaterialSourceInfo = {view: 'methodology', label: '打开写作方法库'}
        add({id: 'methods:root', parent_id: null, kind: '方法', title: '写作方法库', content: '', source})
        const groups = new Map<string, Methodology[]>()
        for (const method of enabledMethods) {
            const category = String(method.category || '').trim() || '通用方法'
            const bucket = groups.get(category)
            if (bucket) bucket.push(method)
            else groups.set(category, [method])
        }
        for (const [category, list] of groups) {
            const categoryId = `methods:category:${encodeURIComponent(category)}`
            add({id: categoryId, parent_id: 'methods:root', kind: '方法分类', title: category, content: '', source})
            for (const method of list) {
                const content = String(method.content || '').trim() || String(method.summary || '').trim()
                add({
                    id: `method:${method.id}`, parent_id: categoryId, kind: '方法',
                    title: method.title, content, source,
                })
            }
        }
    }

    return nodes
}
