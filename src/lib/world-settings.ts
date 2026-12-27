import {parseMarkdownSections} from './markdown-tree'
import type {WorldSetting, WorldSettingCategory} from './types'

export type WorldSettingCategoryMeta = {
    key: WorldSettingCategory
    title: string
    /** 素材树节点 kind，用于提示词拼接素材块匹配 */
    kind: string
    description: string
    /** 该分类无标题纯文本时的默认条目标题 */
    defaultTitle: string
}

export const WORLD_SETTING_CATEGORIES: readonly WorldSettingCategoryMeta[] = [
    {
        key: 'basic',
        title: '故事基础',
        kind: '设定',
        description: '作品定位、核心卖点与故事背景。',
        defaultTitle: '故事简介',
    },
    {
        key: 'rules',
        title: '世界运行规则',
        kind: '背景',
        description: '天地结构、力量体系、经济资源、地理势力、历史约束与禁忌。',
        defaultTitle: '世界观总览',
    },
    {
        key: 'outline',
        title: '全书 / 当前卷大纲',
        kind: '大纲',
        description: '故事主线、阶段目标，以及卷与卷之间的升级关系。',
        defaultTitle: '全书大纲',
    },
    {
        key: 'style',
        title: '文风档案',
        kind: '文风',
        description: '视角、叙事节奏、对话风格、描写密度与表达禁忌。',
        defaultTitle: '文风规范',
    },
]

export const WORLD_SETTING_CATEGORY_KEYS: WorldSettingCategory[] = WORLD_SETTING_CATEGORIES.map(item => item.key)

export function worldCategoryMeta(category: string): WorldSettingCategoryMeta {
    return WORLD_SETTING_CATEGORIES.find(item => item.key === category) || WORLD_SETTING_CATEGORIES[1]
}

export function isWorldSettingCategory(value: unknown): value is WorldSettingCategory {
    return typeof value === 'string' && WORLD_SETTING_CATEGORIES.some(item => item.key === value)
}

/** 从 Markdown 标题层级生成分类下的一棵初始条目树（用于旧数据迁移、AI 生成导入）。 */
export type WorldSettingSeedNode = {
    title: string
    content: string
    children: WorldSettingSeedNode[]
}

export function markdownToWorldSettingForest(category: WorldSettingCategory, markdown: string): WorldSettingSeedNode[] {
    const meta = worldCategoryMeta(category)
    const parsed = parseMarkdownSections(String(markdown || ''))
    const mapNode = (section: {title: string; content: string; children: any[]}): WorldSettingSeedNode => ({
        title: section.title.trim() || '未命名设定',
        content: section.content,
        children: section.children.map(mapNode),
    })
    const roots = parsed.sections.map(mapNode)
    if (parsed.preamble) roots.unshift({title: meta.defaultTitle, content: parsed.preamble, children: []})
    if (!roots.length && markdown.trim()) {
        roots.push({title: meta.defaultTitle, content: markdown.trim(), children: []})
    }
    return roots
}

type SettingLike = Pick<WorldSetting, 'id' | 'category' | 'parent_id' | 'title' | 'content'> & {
    sort_order?: number
    created_at?: string
    updated_at?: string
}

function compareSettings(a: SettingLike, b: SettingLike): number {
    const order = (a.sort_order ?? 0) - (b.sort_order ?? 0)
    if (order) return order
    const created = String(a.created_at || '').localeCompare(String(b.created_at || ''))
    if (created) return created
    return String(a.id).localeCompare(String(b.id))
}

/** 按分类内父子关系排序并展开为树序列（父节点在前、子节点紧随其后）。 */
export function orderWorldSettings<T extends SettingLike>(rows: T[], category?: WorldSettingCategory): Array<T & {depth: number}> {
    const list = (category ? rows.filter(row => row.category === category) : [...rows]).sort(compareSettings)
    const ids = new Set(list.map(row => row.id))
    const children = new Map<string | null, T[]>()
    for (const row of list) {
        const parent = row.parent_id && ids.has(row.parent_id) && row.parent_id !== row.id ? row.parent_id : null
        const bucket = children.get(parent)
        if (bucket) bucket.push(row)
        else children.set(parent, [row])
    }
    if (category) {
        // 不同分类之间互不挂接；仅在当前分类内构建
    }
    const out: Array<T & {depth: number}> = []
    const seen = new Set<string>()
    const walk = (parentId: string | null, depth: number) => {
        for (const row of children.get(parentId) || []) {
            if (seen.has(row.id)) continue
            seen.add(row.id)
            out.push({...row, depth})
            walk(row.id, depth + 1)
        }
    }
    walk(null, 0)
    for (const row of list) {
        if (seen.has(row.id)) continue
        seen.add(row.id)
        out.push({...row, depth: 0})
    }
    return out
}

/** 把某一分类的设定条目还原为带标题层级的 Markdown（用于 AI 上下文、镜像文件与生成参考）。 */
export function worldSettingsToMarkdown(rows: SettingLike[], category: WorldSettingCategory): string {
    const ordered = orderWorldSettings(rows, category)
    if (!ordered.length) return ''
    return ordered.map(row => {
        const heading = `${'#'.repeat(Math.max(2, Math.min(6, 2 + row.depth)))} ${row.title || '未命名设定'}`
        const content = String(row.content || '').trim()
        return content ? `${heading}\n\n${content}` : heading
    }).join('\n\n')
}

/** 汇总所有分类文本，便于提示词与生成上下文使用。 */
export function worldSettingsContext(rows: SettingLike[]): Record<WorldSettingCategory, string> {
    return {
        basic: worldSettingsToMarkdown(rows, 'basic'),
        rules: worldSettingsToMarkdown(rows, 'rules'),
        outline: worldSettingsToMarkdown(rows, 'outline'),
        style: worldSettingsToMarkdown(rows, 'style'),
    }
}
