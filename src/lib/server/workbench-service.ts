import {randomUUID} from 'node:crypto'
import {all, one, run, transaction} from './db'
import {ApiFault} from './api-fault'
import {DEFAULT_PROMPT_TEMPLATES, type DefaultTemplateSeed} from '../prompt-workbench/defaults'
import type {
    MaterialNode,
    MaterialNodeDraft,
    PromptTemplate,
    PromptTemplateInput,
} from '../prompt-workbench/types'
import {getDescendantIds} from '../prompt-workbench/selection'
import {
    MAX_CONTENT_LENGTH,
    MAX_KIND_LENGTH,
    MAX_TITLE_LENGTH,
    MAX_TREE_DEPTH,
    isPlainObject,
    parseMaterialNodeDrafts,
    parseMaterialNodeFields,
    parseTemplateInput,
} from '../prompt-workbench/validation'

const now = () => new Date().toISOString()
const makeId = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`

function fail(message: string, status = 400): never {
    throw new ApiFault(message, status)
}

const fromJson = <T, >(value: string | null | undefined, fallback: T): T => {
    try {
        return value ? JSON.parse(value) as T : fallback
    } catch {
        return fallback
    }
}

const json = (value: unknown) => JSON.stringify(value ?? null)

function bumpRevision(previous: string): string {
    const prev = new Date(previous).getTime()
    const base = Number.isFinite(prev) ? Math.max(Date.now(), prev + 1) : Date.now()
    return new Date(base).toISOString()
}

function requireProject(projectId: string): void {
    if (!one('SELECT id FROM projects WHERE id=?', projectId)) fail('小说项目不存在', 404)
}

// ---------- Materials ----------

function rowToMaterial(row: Record<string, any>): MaterialNode {
    return {
        id: String(row.id),
        project_id: String(row.project_id),
        parent_id: row.parent_id == null ? null : String(row.parent_id),
        kind: String(row.kind ?? '其他'),
        title: String(row.title ?? ''),
        content: String(row.content ?? ''),
        sort_order: Number(row.sort_order ?? 0),
        created_at: String(row.created_at ?? ''),
        updated_at: String(row.updated_at ?? ''),
    }
}

function listMaterials(projectId: string): MaterialNode[] {
    return all('SELECT * FROM material_nodes WHERE project_id=? ORDER BY sort_order, created_at, id', projectId)
        .map(rowToMaterial)
}

function getMaterial(projectId: string, nodeId: string): MaterialNode {
    const row = one('SELECT * FROM material_nodes WHERE project_id=? AND id=?', projectId, nodeId)
    if (!row) fail('素材节点不存在', 404)
    return rowToMaterial(row)
}

function childrenOf(projectId: string, parentId: string | null): MaterialNode[] {
    const rows = parentId == null
        ? all('SELECT * FROM material_nodes WHERE project_id=? AND parent_id IS NULL ORDER BY sort_order, created_at, id', projectId)
        : all('SELECT * FROM material_nodes WHERE project_id=? AND parent_id=? ORDER BY sort_order, created_at, id', projectId, parentId)
    return rows.map(rowToMaterial)
}

function depthOf(nodesById: Map<string, MaterialNode>, nodeId: string): number {
    let depth = 0
    let current: MaterialNode | undefined = nodesById.get(nodeId)
    const seen = new Set<string>()
    while (current && !seen.has(current.id)) {
        seen.add(current.id)
        depth += 1
        current = current.parent_id ? nodesById.get(current.parent_id) : undefined
    }
    return depth
}

function subtreeHeight(nodes: MaterialNode[], rootId: string): number {
    const children = new Map<string, string[]>()
    for (const node of nodes) {
        if (!node.parent_id) continue
        const bucket = children.get(node.parent_id)
        if (bucket) bucket.push(node.id)
        else children.set(node.parent_id, [node.id])
    }
    const visit = (id: string, seen: Set<string>): number => {
        if (seen.has(id)) return 0
        seen.add(id)
        let height = 1
        for (const child of children.get(id) || []) height = Math.max(height, 1 + visit(child, seen))
        return height
    }
    return visit(rootId, new Set())
}

function normalizeParentId(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null
    if (typeof value !== 'string') fail('父节点 id 无效')
    return value.trim() || null
}

function createMaterial(projectId: string, body: Record<string, unknown>): MaterialNode {
    const fields = parseMaterialNodeFields(body)
    if (!fields.ok) fail(fields.errors.join('；'))
    const parentId = normalizeParentId(body.parent_id)
    if (parentId) {
        const parent = getMaterial(projectId, parentId)
        const nodesById = new Map(listMaterials(projectId).map(node => [node.id, node]))
        if (depthOf(nodesById, parent.id) + 1 > MAX_TREE_DEPTH) fail(`素材树最多 ${MAX_TREE_DEPTH} 层`)
    }
    const siblings = childrenOf(projectId, parentId)
    const sortOrder = siblings.reduce((max, node) => Math.max(max, node.sort_order), -1) + 1
    const id = makeId('mat')
    const timestamp = now()
    run('INSERT INTO material_nodes(id,project_id,parent_id,kind,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id, projectId, parentId, fields.value.kind, fields.value.title, fields.value.content, sortOrder, timestamp, timestamp)
    return getMaterial(projectId, id)
}

function updateMaterial(projectId: string, nodeId: string, body: Record<string, unknown>): MaterialNode {
    const existing = getMaterial(projectId, nodeId)
    const expected = typeof body.expected_revision === 'string' ? body.expected_revision : ''
    if (!expected) fail('缺少 expected_revision')
    if (expected !== existing.updated_at) fail('素材节点已在其他位置更新，请重新加载后再保存。', 409)

    const updates: {title?: string; kind?: string; content?: string; parent_id?: string | null; sort_order?: number} = {}
    if (Object.hasOwn(body, 'title')) {
        const title = typeof body.title === 'string' ? body.title.trim() : ''
        if (!title) fail('素材标题不能为空')
        if (title.length > MAX_TITLE_LENGTH) fail(`素材标题最多 ${MAX_TITLE_LENGTH} 个字符`)
        if (title !== existing.title) updates.title = title
    }
    if (Object.hasOwn(body, 'kind')) {
        if (typeof body.kind !== 'string') fail('素材类型必须是字符串')
        const kind = body.kind.trim() || '其他'
        if (kind.length > MAX_KIND_LENGTH) fail(`素材类型最多 ${MAX_KIND_LENGTH} 个字符`)
        if (kind !== existing.kind) updates.kind = kind
    }
    if (Object.hasOwn(body, 'content')) {
        if (typeof body.content !== 'string') fail('素材正文必须是字符串')
        if (body.content.length > MAX_CONTENT_LENGTH) fail(`素材正文最多 ${MAX_CONTENT_LENGTH} 个字符`)
        if (body.content !== existing.content) updates.content = body.content
    }
    if (Object.hasOwn(body, 'parent_id')) {
        const parentId = normalizeParentId(body.parent_id)
        if (parentId !== existing.parent_id) {
            if (parentId) {
                const nodes = listMaterials(projectId)
                const nodesById = new Map(nodes.map(node => [node.id, node]))
                const target = getMaterial(projectId, parentId)
                if (target.id === existing.id) fail('不能把节点移动到自身下面')
                let cursor: MaterialNode | undefined = target
                const seen = new Set<string>()
                while (cursor && !seen.has(cursor.id)) {
                    if (cursor.id === existing.id) fail('不能把节点移动到自己的后代下面')
                    seen.add(cursor.id)
                    cursor = cursor.parent_id ? nodesById.get(cursor.parent_id) : undefined
                }
                if (depthOf(nodesById, target.id) + subtreeHeight(nodes, existing.id) > MAX_TREE_DEPTH) {
                    fail(`移动后素材树将超过 ${MAX_TREE_DEPTH} 层`)
                }
            }
            updates.parent_id = parentId
            updates.sort_order = childrenOf(projectId, parentId).reduce((max, node) => Math.max(max, node.sort_order), -1) + 1
        }
    }

    const columns = Object.keys(updates)
    if (!columns.length) return existing
    const assignments = columns.map(column => `${column}=?`).join(',')
    run(`UPDATE material_nodes SET ${assignments}, updated_at=? WHERE project_id=? AND id=?`,
        ...columns.map(column => updates[column as keyof typeof updates]), bumpRevision(existing.updated_at), projectId, nodeId)
    return getMaterial(projectId, nodeId)
}

function deleteMaterial(projectId: string, nodeId: string): {deleted: true; deleted_count: number} {
    getMaterial(projectId, nodeId)
    const nodes = listMaterials(projectId)
    const deletedCount = getDescendantIds(nodes, nodeId).length + 1
    run('DELETE FROM material_nodes WHERE project_id=? AND id=?', projectId, nodeId)
    return {deleted: true, deleted_count: deletedCount}
}

function reorderMaterials(projectId: string, body: Record<string, unknown>): {ok: true} {
    const parentId = normalizeParentId(body.parent_id)
    if (parentId) getMaterial(projectId, parentId)
    const orderedIdsRaw = body.ordered_ids
    if (!Array.isArray(orderedIdsRaw) || orderedIdsRaw.some(id => typeof id !== 'string')) fail('ordered_ids 必须是字符串数组')
    const orderedIds = Array.from(new Set(orderedIdsRaw as string[]))
    const siblings = childrenOf(projectId, parentId)
    if (orderedIds.length !== siblings.length || orderedIds.length !== orderedIdsRaw.length) fail('排序列表与当前子节点不一致')
    const siblingIds = new Set(siblings.map(node => node.id))
    if (orderedIds.some(id => !siblingIds.has(id))) fail('排序列表包含不属于该父节点的子节点')
    transaction(() => {
        orderedIds.forEach((id, index) => {
            run('UPDATE material_nodes SET sort_order=? WHERE project_id=? AND id=?', index, projectId, id)
        })
    })
    return {ok: true}
}

function insertDrafts(projectId: string, parentId: string | null, drafts: MaterialNodeDraft[]): MaterialNode[] {
    const inserted: MaterialNode[] = []
    let cursor = childrenOf(projectId, parentId).reduce((max, node) => Math.max(max, node.sort_order), -1)
    for (const draft of drafts) {
        cursor += 1
        const id = makeId('mat')
        const timestamp = now()
        run('INSERT INTO material_nodes(id,project_id,parent_id,kind,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
            id, projectId, parentId, draft.kind, draft.title, draft.content, cursor, timestamp, timestamp)
        inserted.push(getMaterial(projectId, id))
        inserted.push(...insertDrafts(projectId, id, draft.children))
    }
    return inserted
}

function batchCreateMaterials(projectId: string, body: Record<string, unknown>): {
    created_count: number
    root_ids: string[]
    nodes: MaterialNode[]
} {
    const targetParentId = normalizeParentId(body.target_parent_id)
    let baseDepth = 0
    if (targetParentId) {
        getMaterial(projectId, targetParentId)
        const nodesById = new Map(listMaterials(projectId).map(node => [node.id, node]))
        baseDepth = depthOf(nodesById, targetParentId)
    }
    const parsed = parseMaterialNodeDrafts(body.nodes, baseDepth)
    if (!parsed.ok) fail(parsed.errors.join('；'))
    const result = transaction(() => {
        let existingCount = 0
        const countExisting = (drafts: MaterialNodeDraft[]) => {
            for (const draft of drafts) {
                existingCount += 1
                countExisting(draft.children)
            }
        }
        countExisting(parsed.value.nodes)
        if (existingCount !== parsed.value.count) fail('导入节点数量校验失败')
        const inserted = insertDrafts(projectId, targetParentId, parsed.value.nodes)
        const rootIds: string[] = []
        // 根节点在 inserted 中位于每个根子树的第一项
        let index = 0
        for (const draft of parsed.value.nodes) {
            const root = inserted[index]
            if (root) rootIds.push(root.id)
            let subtreeCount = 0
            const countDraft = (node: MaterialNodeDraft) => {
                subtreeCount += 1
                node.children.forEach(countDraft)
            }
            countDraft(draft)
            index += subtreeCount
        }
        return {created_count: inserted.length, root_ids: rootIds, nodes: inserted}
    })
    return result
}

// ---------- Templates ----------

function rowToTemplate(row: Record<string, any>): PromptTemplate {
    return {
        id: String(row.id),
        project_id: String(row.project_id),
        builtin_key: row.builtin_key == null ? null : String(row.builtin_key),
        name: String(row.name ?? ''),
        description: String(row.description ?? ''),
        output_mode: row.output_mode === 'json' ? 'json' : 'text',
        blocks: fromJson(row.blocks_json, []),
        schema: row.schema_json == null ? null : fromJson(row.schema_json, null),
        title_field_key: row.title_field_key == null ? null : String(row.title_field_key),
        output_instruction: String(row.output_instruction ?? ''),
        default_backfill: fromJson(row.default_backfill_json, {mode: 'none'}),
        sort_order: Number(row.sort_order ?? 0),
        created_at: String(row.created_at ?? ''),
        updated_at: String(row.updated_at ?? ''),
    }
}

function getTemplateRow(projectId: string, templateId: string): Record<string, any> {
    const row = one('SELECT * FROM prompt_templates WHERE project_id=? AND id=?', projectId, templateId)
    if (!row) fail('任务模板不存在', 404)
    return row
}

function insertTemplate(projectId: string, input: PromptTemplateInput, builtinKey: string | null, sortOrder: number): string {
    const id = makeId('tpl')
    const timestamp = now()
    run(`INSERT INTO prompt_templates(id,project_id,builtin_key,name,description,output_mode,blocks_json,schema_json,title_field_key,output_instruction,default_backfill_json,sort_order,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, projectId, builtinKey, input.name, input.description, input.output_mode,
        json(input.blocks), input.schema ? json(input.schema) : null, input.title_field_key,
        input.output_instruction, json(input.default_backfill), sortOrder, timestamp, timestamp)
    return id
}

function toTemplateInput(seed: DefaultTemplateSeed): PromptTemplateInput {
    return {
        name: seed.name,
        description: seed.description,
        output_mode: seed.output_mode,
        blocks: seed.blocks,
        schema: seed.schema,
        title_field_key: seed.title_field_key,
        output_instruction: seed.output_instruction,
        default_backfill: seed.default_backfill,
    }
}

function ensureSeeded(projectId: string): void {
    requireProject(projectId)
    transaction(() => {
        const inserted = run('INSERT OR IGNORE INTO project_workbench_meta(project_id, templates_seeded_at) VALUES(?,?)', projectId, now())
        if (Number(inserted.changes) > 0) {
            for (const seed of DEFAULT_PROMPT_TEMPLATES) {
                const parsed = parseTemplateInput(toTemplateInput(seed))
                if (!parsed.ok) throw new Error(`内置模板「${seed.name}」校验失败：${parsed.errors.join('；')}`)
                insertTemplate(projectId, parsed.value, seed.builtinKey, seed.sortOrder)
            }
        }
    })
}

function listTemplates(projectId: string, seed = true): PromptTemplate[] {
    if (seed) ensureSeeded(projectId)
    else requireProject(projectId)
    return all('SELECT * FROM prompt_templates WHERE project_id=? ORDER BY sort_order, created_at, id', projectId)
        .map(rowToTemplate)
}

function createTemplate(projectId: string, body: Record<string, unknown>): PromptTemplate {
    requireProject(projectId)
    const parsed = parseTemplateInput(body)
    if (!parsed.ok) fail(parsed.errors.join('；'))
    const maxOrder = Number(one('SELECT COALESCE(MAX(sort_order), -1) AS m FROM prompt_templates WHERE project_id=?', projectId)?.m ?? -1)
    const id = transaction(() => insertTemplate(projectId, parsed.value, null, maxOrder + 1))
    return rowToTemplate(getTemplateRow(projectId, id))
}

function updateTemplate(projectId: string, templateId: string, body: Record<string, unknown>): PromptTemplate {
    requireProject(projectId)
    const existingRow = getTemplateRow(projectId, templateId)
    const existing = rowToTemplate(existingRow)
    const expected = typeof body.expected_revision === 'string' ? body.expected_revision : ''
    if (!expected) fail('缺少 expected_revision')
    if (expected !== existing.updated_at) fail('模板已在其他位置更新，请重新加载后再保存。', 409)

    const merged: Record<string, unknown> = {
        name: existing.name,
        description: existing.description,
        output_mode: existing.output_mode,
        blocks: existing.blocks,
        schema: existing.schema,
        title_field_key: existing.title_field_key,
        output_instruction: existing.output_instruction,
        default_backfill: existing.default_backfill,
    }
    for (const key of Object.keys(merged)) {
        if (Object.hasOwn(body, key)) merged[key] = body[key]
    }
    const parsed = parseTemplateInput(merged)
    if (!parsed.ok) fail(parsed.errors.join('；'))
    const next = parsed.value
    const nextRevision = bumpRevision(existing.updated_at)
    run(`UPDATE prompt_templates
         SET name=?, description=?, output_mode=?, blocks_json=?, schema_json=?, title_field_key=?, output_instruction=?, default_backfill_json=?, updated_at=?
         WHERE project_id=? AND id=?`,
        next.name, next.description, next.output_mode, json(next.blocks),
        next.schema ? json(next.schema) : null, next.title_field_key, next.output_instruction,
        json(next.default_backfill), nextRevision, projectId, templateId)
    return rowToTemplate(getTemplateRow(projectId, templateId))
}

function deleteTemplate(projectId: string, templateId: string): {deleted: true} {
    requireProject(projectId)
    getTemplateRow(projectId, templateId)
    run('DELETE FROM prompt_templates WHERE project_id=? AND id=?', projectId, templateId)
    return {deleted: true}
}

function restoreDefaultTemplates(projectId: string): PromptTemplate[] {
    ensureSeeded(projectId)
    transaction(() => {
        const existing = new Set(all('SELECT builtin_key FROM prompt_templates WHERE project_id=? AND builtin_key IS NOT NULL', projectId)
            .map(row => String(row.builtin_key)))
        let maxOrder = Number(one('SELECT COALESCE(MAX(sort_order), -1) AS m FROM prompt_templates WHERE project_id=?', projectId)?.m ?? -1)
        for (const seed of DEFAULT_PROMPT_TEMPLATES) {
            if (existing.has(seed.builtinKey)) continue
            const parsed = parseTemplateInput(toTemplateInput(seed))
            if (!parsed.ok) continue
            maxOrder += 1
            insertTemplate(projectId, parsed.value, seed.builtinKey, maxOrder)
        }
    })
    return listTemplates(projectId, false)
}

// ---------- Dispatcher ----------

/**
 * 处理提示词拼接工作台相关 API；非本模块路由返回 undefined，交回原有分发逻辑。
 */
export async function dispatchWorkbenchApi(method: string, segments: string[], rawBody: unknown): Promise<any> {
    if (segments[0] !== 'projects' || segments.length < 3) return undefined
    const projectId = segments[1]
    const resource = segments[2]
    if (resource !== 'materials' && resource !== 'prompt-templates') return undefined
    const verb = method.toUpperCase()
    const body = isPlainObject(rawBody) ? rawBody : {}
    requireProject(projectId)

    if (resource === 'materials') {
        if (segments.length === 3) {
            if (verb === 'GET') return listMaterials(projectId)
            if (verb === 'POST') return createMaterial(projectId, body)
            return undefined
        }
        if (segments.length === 4 && segments[3] === 'reorder' && verb === 'POST') return reorderMaterials(projectId, body)
        if (segments.length === 4 && segments[3] === 'batch' && verb === 'POST') return batchCreateMaterials(projectId, body)
        if (segments.length === 4) {
            const nodeId = segments[3]
            if (verb === 'PATCH') return updateMaterial(projectId, nodeId, body)
            if (verb === 'DELETE') return deleteMaterial(projectId, nodeId)
        }
        return undefined
    }

    if (segments.length === 3) {
        if (verb === 'GET') return listTemplates(projectId)
        if (verb === 'POST') return createTemplate(projectId, body)
        return undefined
    }
    if (segments.length === 4 && segments[3] === 'restore-defaults' && verb === 'POST') {
        return restoreDefaultTemplates(projectId)
    }
    if (segments.length === 4) {
        const templateId = segments[3]
        if (verb === 'PATCH') return updateTemplate(projectId, templateId, body)
        if (verb === 'DELETE') return deleteTemplate(projectId, templateId)
    }
    return undefined
}
