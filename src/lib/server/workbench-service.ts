import {randomUUID} from 'node:crypto'
import {all, one, run, transaction} from './db'
import {ApiFault} from './api-fault'
import {DEFAULT_PROMPT_TEMPLATES, type DefaultTemplateSeed} from '../prompt-workbench/defaults'
import type {
    BackfillDefault,
    JsonFieldNode,
    JsonImportTarget,
    PromptTemplate,
    PromptTemplateInput,
} from '../prompt-workbench/types'
import {
    isPlainObject,
    parseBackfillDefault,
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

// ---------- Prompt templates ----------

function inferJsonTarget(builtinKey: string | null, schema: JsonFieldNode | null): JsonImportTarget {
    if (builtinKey === 'character') return 'character'
    const label = schema?.label || ''
    return label.includes('人物') ? 'character' : 'world_setting'
}

function rowToTemplate(row: Record<string, any>): PromptTemplate {
    const outputMode = row.output_mode === 'json' ? 'json' : 'text'
    const schema = row.schema_json == null ? null : fromJson<JsonFieldNode | null>(row.schema_json, null)
    const backfill = parseBackfillDefault(fromJson(row.default_backfill_json, {mode: 'none'}))
    const builtinKey = row.builtin_key == null ? null : String(row.builtin_key)
    return {
        id: String(row.id),
        project_id: String(row.project_id),
        builtin_key: builtinKey,
        name: String(row.name ?? ''),
        description: String(row.description ?? ''),
        output_mode: outputMode,
        blocks: fromJson(row.blocks_json, []),
        schema,
        title_field_key: row.title_field_key == null ? null : String(row.title_field_key),
        output_instruction: String(row.output_instruction ?? ''),
        default_backfill: backfill.ok ? backfill.value : {mode: 'none'},
        json_target: outputMode === 'json' ? inferJsonTarget(builtinKey, schema) : null,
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
    run(`INSERT INTO prompt_templates(id,project_id,builtin_key,name,description,output_mode,blocks_json,schema_json,title_field_key,output_instruction,default_backfill_json,json_target,sort_order,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, projectId, builtinKey, input.name, input.description, input.output_mode,
        json(input.blocks), input.schema ? json(input.schema) : null, input.title_field_key,
        input.output_instruction, json(input.default_backfill), input.json_target, sortOrder, timestamp, timestamp)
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
        json_target: seed.json_target,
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
        json_target: existing.json_target,
    }
    for (const key of Object.keys(merged)) {
        if (Object.hasOwn(body, key)) merged[key] = body[key]
    }
    const parsed = parseTemplateInput(merged)
    if (!parsed.ok) fail(parsed.errors.join('；'))
    const next = parsed.value
    const nextRevision = bumpRevision(existing.updated_at)
    run(`UPDATE prompt_templates
         SET name=?, description=?, output_mode=?, blocks_json=?, schema_json=?, title_field_key=?, output_instruction=?, default_backfill_json=?, json_target=?, updated_at=?
         WHERE project_id=? AND id=?`,
        next.name, next.description, next.output_mode, json(next.blocks),
        next.schema ? json(next.schema) : null, next.title_field_key, next.output_instruction,
        json(next.default_backfill), next.json_target, nextRevision, projectId, templateId)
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
 * 处理提示词拼接工作台相关 API；素材树由既有领域数据派生，这里只维护用户的任务模板。
 * 非本模块路由返回 undefined，交回原有分发逻辑。
 */
export async function dispatchWorkbenchApi(method: string, segments: string[], rawBody: unknown): Promise<any> {
    if (segments[0] !== 'projects' || segments.length < 3) return undefined
    if (segments[2] !== 'prompt-templates') return undefined
    const projectId = segments[1]
    const verb = method.toUpperCase()
    const body = isPlainObject(rawBody) ? rawBody : {}
    requireProject(projectId)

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
