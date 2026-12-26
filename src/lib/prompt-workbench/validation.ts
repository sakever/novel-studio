import type {
    BackfillDefault,
    InputSource,
    JsonFieldNode,
    JsonFieldType,
    MaterialNodeDraft,
    PromptBlock,
    PromptTemplateInput,
} from './types'

export const MAX_TREE_DEPTH = 20
export const MAX_BATCH_NODES = 500
export const MAX_TITLE_LENGTH = 200
export const MAX_KIND_LENGTH = 40
export const MAX_CONTENT_LENGTH = 200000
export const MAX_BLOCK_TEXT_LENGTH = 50000

const TEMPLATE_NAME_LIMIT = 80
const TEMPLATE_DESCRIPTION_LIMIT = 1000
const BLOCK_TITLE_LIMIT = 80
const FIELD_KEY_LIMIT = 40
const FIELD_LABEL_LIMIT = 80
const FIELD_DESCRIPTION_LIMIT = 500
const OUTPUT_INSTRUCTION_LIMIT = 10000
const MAX_BLOCKS = 50
const MAX_BLOCK_KINDS = 50
const INPUT_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
const JSON_TYPES: JsonFieldType[] = ['text', 'string', 'number', 'boolean', 'object', 'array']

export type Result<T> = {ok: true; value: T} | {ok: false; errors: string[]}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseInputSource(value: unknown, path = '来源'): Result<InputSource> {
    if (!isPlainObject(value)) return {ok: false, errors: [`${path}无效`]}
    if (value.type === 'custom') return {ok: true, value: {type: 'custom'}}
    if (value.type === 'chapter') {
        const chapterId = typeof value.chapterId === 'string' ? value.chapterId.trim() : ''
        const field = value.field
        if (!chapterId) return {ok: false, errors: [`${path}缺少章节`]}
        if (field !== 'body' && field !== 'outline') return {ok: false, errors: [`${path}的 field 必须是 body 或 outline`]}
        return {ok: true, value: {type: 'chapter', chapterId, field}}
    }
    if (value.type === 'node') {
        const nodeId = typeof value.nodeId === 'string' ? value.nodeId.trim() : ''
        if (!nodeId) return {ok: false, errors: [`${path}缺少素材节点`]}
        return {ok: true, value: {type: 'node', nodeId}}
    }
    return {ok: false, errors: [`${path}类型无效`]}
}

export function parseBackfillDefault(value: unknown): Result<BackfillDefault> {
    if (value === undefined || value === null) return {ok: true, value: {mode: 'none'}}
    if (!isPlainObject(value)) return {ok: false, errors: ['默认回填方式无效']}
    const mode = value.mode
    if (mode === 'none' || mode === 'chapter_body_append' || mode === 'chapter_body_replace' || mode === 'chapter_outline_replace') {
        return {ok: true, value: {mode}}
    }
    if (mode === 'node_content_replace') {
        const nodeId = typeof value.nodeId === 'string' && value.nodeId.trim() ? value.nodeId.trim() : undefined
        return {ok: true, value: {mode, ...(nodeId ? {nodeId} : {})}}
    }
    if (mode === 'new_node') {
        const parentId = typeof value.parentId === 'string' && value.parentId.trim() ? value.parentId.trim() : null
        const kind = typeof value.kind === 'string' ? value.kind.trim().slice(0, MAX_KIND_LENGTH) : undefined
        return {ok: true, value: {mode, parentId, ...(kind ? {kind} : {})}}
    }
    return {ok: false, errors: ['默认回填方式 mode 无效']}
}

function parseSchemaField(
    raw: unknown,
    path: string,
    root: boolean,
): {value: JsonFieldNode; errors: string[]} {
    const errors: string[] = []
    if (!isPlainObject(raw)) return {value: null as unknown as JsonFieldNode, errors: [`${path}必须是对象`]}

    const keyRaw = typeof raw.key === 'string' ? raw.key.trim() : ''
    const key = keyRaw || (root ? 'item' : '')
    if (!key) errors.push(`${path}缺少字段 key`)
    else if (key.length > FIELD_KEY_LIMIT) errors.push(`${path}的 key 过长（最多 ${FIELD_KEY_LIMIT} 字符）`)

    const label = typeof raw.label === 'string' ? raw.label.trim() : ''
    if (!label) errors.push(`${path}缺少显示标签`)
    else if (label.length > FIELD_LABEL_LIMIT) errors.push(`${path}的显示标签过长（最多 ${FIELD_LABEL_LIMIT} 字符）`)

    const type = raw.type as JsonFieldType
    if (!JSON_TYPES.includes(type)) errors.push(`${path}的字段类型无效`)
    if (root && type !== 'object' && type !== 'array') errors.push(`${path}根类型必须是 object 或 array`)

    const description = typeof raw.description === 'string' ? raw.description.trim() : ''
    if (description.length > FIELD_DESCRIPTION_LIMIT) errors.push(`${path}的说明过长（最多 ${FIELD_DESCRIPTION_LIMIT} 字符）`)

    const required = root ? false : raw.required === true
    const rawChildren = raw.children == null ? [] : raw.children
    if (!Array.isArray(rawChildren)) errors.push(`${path}.children 必须是数组`)

    const children: JsonFieldNode[] = []
    if (Array.isArray(rawChildren)) {
        const seen = new Set<string>()
        rawChildren.forEach((child, index) => {
            const parsed = parseSchemaField(child, `${path}.children[${index}]`, false)
            errors.push(...parsed.errors)
            if (parsed.value) {
                if (parsed.value.key && seen.has(parsed.value.key)) errors.push(`${path}存在重复字段 key：${parsed.value.key}`)
                seen.add(parsed.value.key)
                children.push(parsed.value)
            }
        })
    }

    const isScalar = type === 'text' || type === 'string' || type === 'number' || type === 'boolean'
    if (isScalar && children.length > 0) errors.push(`${path}（${label || key}）是标量类型，不能包含子字段`)
    if (type === 'object' && children.length === 0) errors.push(`${path}（${label || key}）是对象类型，至少需要一个子字段`)
    if (root && Array.isArray(rawChildren) && children.length === 0) errors.push(`${path}至少需要一个子字段`)
    if (root && type === 'array' && Array.isArray(rawChildren) && children.length === 0) errors.push(`${path}根数组至少需要一个对象字段`)

    return {
        value: {key, label, type, description, required, children},
        errors,
    }
}

export function parseJsonSchema(value: unknown): Result<JsonFieldNode> {
    if (!isPlainObject(value)) return {ok: false, errors: ['字段树必须是对象']}
    const parsed = parseSchemaField(value, '字段树', true)
    if (parsed.errors.length) return {ok: false, errors: parsed.errors}
    return {ok: true, value: parsed.value}
}

function parseBlock(raw: unknown, index: number): {value: PromptBlock | null; errors: string[]} {
    const label = `提示词块 #${index + 1}`
    if (!isPlainObject(raw)) return {value: null, errors: [`${label}必须是对象`]}
    const errors: string[] = []
    const id = typeof raw.id === 'string' ? raw.id.trim() : ''
    if (!id) errors.push(`${label}缺少 id`)
    else if (id.length > 80) errors.push(`${label}的 id 过长`)
    const title = typeof raw.title === 'string' ? raw.title.trim() : ''
    if (title.length > BLOCK_TITLE_LIMIT) errors.push(`${label}的标题过长（最多 ${BLOCK_TITLE_LIMIT} 字符）`)
    const text = typeof raw.text === 'string' ? raw.text : ''
    if (text.length > MAX_BLOCK_TEXT_LENGTH) errors.push(`${label}的文本过长（最多 ${MAX_BLOCK_TEXT_LENGTH} 字符）`)

    if (raw.type === 'text') {
        return {value: {id, type: 'text', title, text}, errors}
    }
    if (raw.type === 'material') {
        if (!Array.isArray(raw.kinds)) errors.push(`${label}的 kinds 必须是数组`)
        const kinds: string[] = []
        if (Array.isArray(raw.kinds)) {
            if (raw.kinds.length > MAX_BLOCK_KINDS) errors.push(`${label}的 kind 筛选过多`)
            for (const item of raw.kinds) {
                if (typeof item !== 'string') {
                    errors.push(`${label}的 kind 必须是字符串`)
                    continue
                }
                const kind = item.trim()
                if (!kind) continue
                if (kind.length > MAX_KIND_LENGTH) errors.push(`${label}的 kind 过长：${kind.slice(0, 12)}…`)
                if (!kinds.includes(kind)) kinds.push(kind)
            }
        }
        return {value: {id, type: 'material', title, text, kinds}, errors}
    }
    if (raw.type === 'input') {
        const key = typeof raw.key === 'string' ? raw.key.trim() : ''
        if (!key || !INPUT_KEY_PATTERN.test(key) || key.length > 40) {
            errors.push(`${label}的输入 key 必须以字母或下划线开头，仅含字母/数字/下划线，且不超过 40 字符`)
        }
        const source = parseInputSource(raw.defaultSource ?? {type: 'custom'}, `${label}的默认来源`)
        if (!source.ok) errors.push(...source.errors)
        return {
            value: source.ok
                ? {id, type: 'input', title, text, key, defaultSource: source.value}
                : null,
            errors,
        }
    }
    errors.push(`${label}的类型无效（仅支持 text / material / input）`)
    return {value: null, errors}
}

export function parseTemplateInput(value: unknown): Result<PromptTemplateInput> {
    if (!isPlainObject(value)) return {ok: false, errors: ['模板数据必须是对象']}
    const errors: string[] = []

    const name = typeof value.name === 'string' ? value.name.trim() : ''
    if (!name) errors.push('模板名称不能为空')
    else if (name.length > TEMPLATE_NAME_LIMIT) errors.push(`模板名称最多 ${TEMPLATE_NAME_LIMIT} 个字符`)
    const description = typeof value.description === 'string' ? value.description.trim() : ''
    if (description.length > TEMPLATE_DESCRIPTION_LIMIT) errors.push('模板说明过长')

    const outputMode = value.output_mode === 'json' ? 'json' : value.output_mode === 'text' ? 'text' : null
    if (!outputMode) errors.push('输出模式必须是 text 或 json')

    const blocks: PromptBlock[] = []
    if (!Array.isArray(value.blocks)) {
        errors.push('提示词块列表必须是数组')
    } else if (value.blocks.length === 0) {
        errors.push('模板至少需要一个提示词块')
    } else if (value.blocks.length > MAX_BLOCKS) {
        errors.push(`模板最多 ${MAX_BLOCKS} 个提示词块`)
    } else {
        const ids = new Set<string>()
        const inputKeys = new Set<string>()
        value.blocks.forEach((raw, index) => {
            const parsed = parseBlock(raw, index)
            errors.push(...parsed.errors)
            if (!parsed.value) return
            if (parsed.value.id) {
                if (ids.has(parsed.value.id)) errors.push(`提示词块 id 重复：${parsed.value.id}`)
                ids.add(parsed.value.id)
            }
            if (parsed.value.type === 'input' && parsed.value.key) {
                if (inputKeys.has(parsed.value.key)) errors.push(`输入块 key 重复：${parsed.value.key}`)
                inputKeys.add(parsed.value.key)
            }
            blocks.push(parsed.value)
        })
    }

    let schema: JsonFieldNode | null = null
    if (value.schema != null) {
        const parsed = parseJsonSchema(value.schema)
        if (!parsed.ok) errors.push(...parsed.errors.map(error => `字段树：${error}`))
        else schema = parsed.value
    }
    if (outputMode === 'json' && value.schema == null) errors.push('JSON 输出模式必须提供字段树')

    let titleFieldKey: string | null = null
    if (value.title_field_key != null && value.title_field_key !== '') {
        if (typeof value.title_field_key !== 'string') errors.push('节点标题字段无效')
        else titleFieldKey = value.title_field_key.trim() || null
    }
    if (titleFieldKey) {
        if (!schema) {
            errors.push('设置了节点标题字段但未定义字段树')
        } else {
            const field = schema.children.find(child => child.key === titleFieldKey)
            if (!field) errors.push(`节点标题字段不存在：${titleFieldKey}`)
            else if (field.type !== 'string' && field.type !== 'text') errors.push('节点标题字段必须是 string 或 text 类型')
        }
    }

    const outputInstruction = typeof value.output_instruction === 'string' ? value.output_instruction : ''
    if (outputInstruction.length > OUTPUT_INSTRUCTION_LIMIT) errors.push('输出补充指令过长')

    const backfill = parseBackfillDefault(value.default_backfill)
    if (!backfill.ok) errors.push(...backfill.errors)

    if (errors.length || !outputMode || !backfill.ok) return {ok: false, errors}
    return {
        ok: true,
        value: {
            name,
            description,
            output_mode: outputMode,
            blocks,
            schema,
            title_field_key: titleFieldKey,
            output_instruction: outputInstruction,
            default_backfill: backfill.value,
        },
    }
}

export function parseMaterialNodeFields(value: unknown): Result<{title: string; kind: string; content: string}> {
    if (!isPlainObject(value)) return {ok: false, errors: ['素材节点数据必须是对象']}
    const errors: string[] = []
    const title = typeof value.title === 'string' ? value.title.trim() : ''
    if (!title) errors.push('素材标题不能为空')
    else if (title.length > MAX_TITLE_LENGTH) errors.push(`素材标题最多 ${MAX_TITLE_LENGTH} 个字符`)
    const rawKind = typeof value.kind === 'string' ? value.kind.trim() : ''
    const kind = rawKind || '其他'
    if (kind.length > MAX_KIND_LENGTH) errors.push(`素材类型最多 ${MAX_KIND_LENGTH} 个字符`)
    if (value.content != null && typeof value.content !== 'string') errors.push('素材正文必须是字符串')
    const content = typeof value.content === 'string' ? value.content : ''
    if (content.length > MAX_CONTENT_LENGTH) errors.push(`素材正文最多 ${MAX_CONTENT_LENGTH} 个字符`)
    if (errors.length) return {ok: false, errors}
    return {ok: true, value: {title, kind, content}}
}

export function parseMaterialNodeDrafts(
    value: unknown,
    baseDepth = 0,
    limits: {maxNodes?: number; maxDepth?: number} = {},
): Result<{nodes: MaterialNodeDraft[]; count: number}> {
    const maxNodes = limits.maxNodes ?? MAX_BATCH_NODES
    const maxDepth = limits.maxDepth ?? MAX_TREE_DEPTH
    if (!Array.isArray(value) || value.length === 0) return {ok: false, errors: ['导入节点必须是非空数组']}
    const errors: string[] = []
    let count = 0

    const visit = (raw: unknown, depth: number, path: string): MaterialNodeDraft | null => {
        if (errors.length > 20) return null
        if (count >= maxNodes) {
            errors.push(`一次最多导入 ${maxNodes} 个节点`)
            return null
        }
        if (depth > maxDepth) {
            errors.push(`${path}超过最大嵌套深度 ${maxDepth} 层`)
            return null
        }
        if (!isPlainObject(raw)) {
            errors.push(`${path}必须是对象`)
            return null
        }
        const fields = parseMaterialNodeFields(raw)
        if (!fields.ok) {
            errors.push(...fields.errors.map(error => `${path}：${error}`))
            return null
        }
        count += 1
        const rawChildren = raw.children == null ? [] : raw.children
        if (!Array.isArray(rawChildren)) {
            errors.push(`${path}.children 必须是数组`)
            return null
        }
        const children: MaterialNodeDraft[] = []
        rawChildren.forEach((child, index) => {
            const parsed = visit(child, depth + 1, `${path}.children[${index}]`)
            if (parsed) children.push(parsed)
        })
        return {...fields.value, children}
    }

    const nodes: MaterialNodeDraft[] = []
    value.forEach((raw, index) => {
        const parsed = visit(raw, baseDepth + 1, `节点[${index}]`)
        if (parsed) nodes.push(parsed)
    })
    if (errors.length) return {ok: false, errors}
    return {ok: true, value: {nodes, count}}
}
