import type {Chapter, ViewKey} from '../types'

export type MaterialSourceInfo = {
    view: ViewKey
    label: string
}

/**
 * 素材树节点是现有领域数据的派生视图：
 * - 世界观设定：project.world_bible / premise / story_outline / style_guide
 * - 人物与实体：characters / entities（profile 可含 Markdown 标题层级）
 * - 记忆中心：summaries / events / knowledge_changes / foreshadowings
 * - 写作方法库：methodologies
 * 节点不是独立存储的素材记录；id 为合成引用 id，source 指向可编辑的来源页面。
 */
export type MaterialNode = {
    id: string
    project_id: string
    parent_id: string | null
    kind: string
    title: string
    content: string
    sort_order: number
    created_at: string
    updated_at: string
    source?: MaterialSourceInfo
}

export type SelectionMap = Record<string, 'include' | 'exclude'>

export type InputSource =
    | {type: 'custom'}
    | {type: 'chapter'; chapterId: 'current' | string; field: 'body' | 'outline'}
    | {type: 'node'; nodeId: string}

export type InputRuntime = {
    source: InputSource
    customText: string
}

export type PromptBlock =
    | {id: string; type: 'text'; title: string; text: string}
    | {id: string; type: 'material'; title: string; text: string; kinds: string[]}
    | {
        id: string
        type: 'input'
        title: string
        text: string
        key: string
        defaultSource: InputSource
    }

export type JsonFieldType = 'text' | 'string' | 'number' | 'boolean' | 'object' | 'array'

export type JsonFieldNode = {
    key: string
    label: string
    type: JsonFieldType
    description: string
    required: boolean
    children: JsonFieldNode[]
}

export type BackfillDefault =
    | {mode: 'none'}
    | {mode: 'chapter_body_append'}
    | {mode: 'chapter_body_replace'}
    | {mode: 'chapter_outline_replace'}
    | {mode: 'new_world_setting'}
    | {mode: 'new_methodology'}

export type JsonImportTarget = 'character' | 'world_setting'

export type PromptTemplate = {
    id: string
    project_id: string
    builtin_key: string | null
    name: string
    description: string
    output_mode: 'text' | 'json'
    blocks: PromptBlock[]
    schema: JsonFieldNode | null
    title_field_key: string | null
    output_instruction: string
    default_backfill: BackfillDefault
    json_target: JsonImportTarget | null
    sort_order: number
    created_at: string
    updated_at: string
}

export type PromptTemplateInput = {
    name: string
    description: string
    output_mode: 'text' | 'json'
    blocks: PromptBlock[]
    schema: JsonFieldNode | null
    title_field_key: string | null
    output_instruction: string
    default_backfill: BackfillDefault
    json_target: JsonImportTarget | null
}

export type ManifestSource = {
    nodeId: string
    path: string
    title: string
    charCount: number
}

export type ManifestEntry = {
    blockId: string
    blockType: 'text' | 'material' | 'input' | 'output-instruction' | 'output-contract'
    title: string
    included: boolean
    charCount: number
    text: string
    sources?: ManifestSource[]
    note?: string
}

export type AssemblyWarning = {
    code: string
    message: string
    blockId?: string
    nodeId?: string
}

export type AssemblyResult = {
    prompt: string
    entries: ManifestEntry[]
    unmatchedNodeIds: string[]
    warnings: AssemblyWarning[]
    stats: {
        chars: number
        includedNodes: number
        blocks: number
    }
}

export type BuildPromptInput = {
    nodes: MaterialNode[]
    template: PromptTemplate
    selection: SelectionMap
    inputs: Record<string, InputRuntime>
    chapters: Chapter[]
    currentChapterId: string | null
}

/** 拼接台直接调用模型的生成状态。 */
export type GenerationState =
    | {status: 'idle'}
    | {status: 'streaming'}
    | {status: 'stopped'}
    | {status: 'done'; model?: string; isDemo?: boolean}
    | {status: 'error'; message: string}

export const DEFAULT_MATERIAL_KINDS = [
    '背景', '人物', '地点', '势力', '物品', '事件', '伏笔',
    '文风', '示例', '方法', '套路', '黄金三章', '其他',
] as const
