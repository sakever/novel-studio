import type {GeneratedCharacter} from '../types'
import type {JsonFieldNode} from './types'
import {isPlainObject} from './validation'

export type ValidationIssue = {path: string; message: string}
export type JsonValidationResult = {errors: ValidationIssue[]; warnings: ValidationIssue[]}
export type ImportPlanNode = {
    title: string
    kind: string
    content: string
    children: ImportPlanNode[]
    /** 原字段 key，用于回填到人物等结构化来源时的字段映射 */
    fieldKey?: string
}
export type ImportPlanRoot = {tempId: string; label: string; node: ImportPlanNode}
export type ImportPlan = {roots: ImportPlanRoot[]}

const PREFERRED_TITLE_KEYS = ['name', 'title', '姓名', '标题']

function joinPath(path: string, key: string): string {
    return path ? `${path}.${key}` : key
}

function isStringField(field: JsonFieldNode): boolean {
    return field.type === 'string' || field.type === 'text'
}

function inferTitleKeyFromFields(fields: JsonFieldNode[]): string | null {
    for (const key of PREFERRED_TITLE_KEYS) {
        const field = fields.find(item => item.key === key && isStringField(item))
        if (field) return field.key
    }
    return fields.find(isStringField)?.key ?? null
}

/** 配置的标题字段无效时自动推断顶层标题字段。 */
export function inferTitleFieldKey(schema: JsonFieldNode, configured?: string | null): string | null {
    if (configured) {
        const field = schema.children.find(child => child.key === configured)
        if (field && isStringField(field)) return configured
    }
    return inferTitleKeyFromFields(schema.children)
}

/** 从网页 AI 返回内容中容错提取 JSON：整段、代码围栏、首尾括号切片依次尝试。 */
export function extractJson(raw: string): {ok: true; value: unknown} | {ok: false; error: string} {
    const trimmed = (raw || '').replace(/^﻿/, '').trim()
    if (!trimmed) return {ok: false, error: '粘贴内容为空'}

    const candidates: string[] = []
    const add = (text: string) => {
        const value = text.trim()
        if (value && !candidates.includes(value)) candidates.push(value)
    }
    add(trimmed)
    const sources: string[] = [trimmed]
    for (const match of trimmed.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
        add(match[1])
        sources.push(match[1])
    }
    for (const match of trimmed.matchAll(/```\s*([\s\S]*?)```/g)) {
        add(match[1])
        sources.push(match[1])
    }
    for (const source of sources) {
        for (const [open, close] of [['{', '}'], ['[', ']']] as const) {
            const first = source.indexOf(open)
            const last = source.lastIndexOf(close)
            if (first >= 0 && last > first) add(source.slice(first, last + 1))
        }
    }

    let lastError = '没有找到 JSON 内容'
    for (const candidate of candidates) {
        try {
            return {ok: true, value: JSON.parse(candidate)}
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error)
        }
    }
    return {ok: false, error: `无法解析为 JSON：${lastError}`}
}

function validateFields(
    fields: JsonFieldNode[],
    obj: Record<string, unknown>,
    path: string,
    errors: ValidationIssue[],
    warnings: ValidationIssue[],
): void {
    const known = new Set(fields.map(field => field.key))
    for (const field of fields) {
        const value = obj[field.key]
        const fieldPath = joinPath(path, field.key)
        if (value === undefined || value === null) {
            if (field.required) errors.push({path: fieldPath, message: '必填字段缺失'})
            continue
        }
        validateField(field, value, fieldPath, errors, warnings)
    }
    for (const key of Object.keys(obj)) {
        if (!known.has(key)) {
            warnings.push({path: joinPath(path, key), message: '未在字段树中定义，导入时将忽略'})
        }
    }
}

function validateField(
    field: JsonFieldNode,
    value: unknown,
    path: string,
    errors: ValidationIssue[],
    warnings: ValidationIssue[],
): void {
    switch (field.type) {
        case 'string':
        case 'text':
            if (typeof value !== 'string') errors.push({path, message: '应为字符串'})
            return
        case 'number':
            if (typeof value !== 'number' || !Number.isFinite(value)) errors.push({path, message: '应为数字'})
            return
        case 'boolean':
            if (typeof value !== 'boolean') errors.push({path, message: '应为布尔值'})
            return
        case 'object':
            if (!isPlainObject(value)) {
                errors.push({path, message: '应为对象'})
                return
            }
            validateFields(field.children, value, path, errors, warnings)
            return
        case 'array':
            if (!Array.isArray(value)) {
                errors.push({path, message: '应为数组'})
                return
            }
            value.forEach((item, index) => {
                const itemPath = `${path}[${index}]`
                if (field.children.length) {
                    if (!isPlainObject(item)) {
                        errors.push({path: itemPath, message: '应为对象'})
                        return
                    }
                    validateFields(field.children, item, itemPath, errors, warnings)
                } else if (typeof item === 'object' && item !== null) {
                    errors.push({path: itemPath, message: '应为标量值'})
                }
            })
            return
    }
}

/** 按字段树校验 JSON 值；未知字段记警告，不阻止导入。 */
export function validateJsonValue(schema: JsonFieldNode, value: unknown): JsonValidationResult {
    const errors: ValidationIssue[] = []
    const warnings: ValidationIssue[] = []
    if (schema.type === 'array') {
        if (!Array.isArray(value)) {
            errors.push({path: '$', message: '应为 JSON 数组'})
            return {errors, warnings}
        }
        value.forEach((item, index) => {
            const itemPath = `[${index}]`
            if (!isPlainObject(item)) {
                errors.push({path: itemPath, message: '应为对象'})
                return
            }
            validateFields(schema.children, item, itemPath, errors, warnings)
        })
        return {errors, warnings}
    }
    if (!isPlainObject(value)) {
        errors.push({path: '$', message: '应为 JSON 对象'})
        return {errors, warnings}
    }
    validateFields(schema.children, value, '', errors, warnings)
    return {errors, warnings}
}

function kindOf(field: JsonFieldNode): string {
    return (field.label.trim() || field.key.trim() || '其他').slice(0, 40)
}

function titleOf(field: JsonFieldNode): string {
    return field.label.trim() || field.key.trim() || '其他'
}

function scalarText(value: unknown): string {
    if (typeof value === 'string') return value
    if (value === undefined || value === null) return ''
    return String(value)
}

function mapFields(fields: JsonFieldNode[], obj: Record<string, unknown>, skipKey: string | null): ImportPlanNode[] {
    const result: ImportPlanNode[] = []
    for (const field of fields) {
        if (field.key === skipKey) continue
        const value = obj[field.key]
        if (value === undefined || value === null) continue
        const kind = kindOf(field)
        const title = titleOf(field)

        if (field.type === 'text' || field.type === 'string' || field.type === 'number' || field.type === 'boolean') {
            result.push({title, kind, content: scalarText(value), children: [], fieldKey: field.key})
            continue
        }
        if (field.type === 'object') {
            result.push({
                title, kind, content: '', fieldKey: field.key,
                children: isPlainObject(value) ? mapFields(field.children, value, null) : [],
            })
            continue
        }
        if (Array.isArray(value) && field.children.length) {
            const nestedTitleKey = inferTitleKeyFromFields(field.children)
            const children: ImportPlanNode[] = value.map((item, index) => {
                const itemObj = isPlainObject(item) ? item : {}
                const candidate = nestedTitleKey ? itemObj[nestedTitleKey] : undefined
                const usedTitleKey = typeof candidate === 'string' && candidate.trim() ? nestedTitleKey : null
                const itemTitle = usedTitleKey ? String(candidate).trim() : `${title} ${index + 1}`
                return {
                    title: itemTitle,
                    kind,
                    content: '',
                    children: mapFields(field.children, itemObj, usedTitleKey),
                }
            })
            result.push({title, kind, content: '', children, fieldKey: field.key})
            continue
        }
        if (Array.isArray(value)) {
            result.push({
                title, kind,
                content: value.map(item => `- ${scalarText(item)}`).join('\n'),
                children: [],
                fieldKey: field.key,
            })
            continue
        }
        result.push({title, kind, content: scalarText(value), children: [], fieldKey: field.key})
    }
    return result
}

/**
 * 按字段树把校验通过的 JSON 转成待导入节点计划。
 * 根数组每个元素一个根节点（可分别勾选）；根对象生成一个根节点。
 */
export function buildImportPlan(schema: JsonFieldNode, value: unknown, titleFieldKey?: string | null): ImportPlan {
    const topFields = schema.children
    const titleKey = inferTitleFieldKey(schema, titleFieldKey)
    const rootKind = schema.label.trim() || schema.key.trim() || '其他'
    const rootLabel = schema.label.trim() || '生成节点'

    const makeRootNode = (obj: Record<string, unknown>, fallbackTitle: string): ImportPlanNode => {
        const candidate = titleKey ? obj[titleKey] : undefined
        const usedTitleKey = typeof candidate === 'string' && candidate.trim() ? titleKey : null
        const title = usedTitleKey ? String(candidate).trim() : fallbackTitle
        return {
            title,
            kind: rootKind,
            content: '',
            fieldKey: schema.key,
            children: mapFields(topFields, obj, usedTitleKey),
        }
    }

    if (schema.type === 'array') {
        const items = Array.isArray(value) ? value : []
        return {
            roots: items.map((item, index) => {
                const obj = isPlainObject(item) ? item : {}
                const node = makeRootNode(obj, `${rootLabel} ${index + 1}`)
                return {tempId: `root-${index}`, label: node.title, node}
            }),
        }
    }
    const obj = isPlainObject(value) ? value : {}
    const node = makeRootNode(obj, rootLabel)
    return {roots: [{tempId: 'root-0', label: node.title, node}]}
}

export function countPlanNodes(nodes: ImportPlanNode[]): number {
    return nodes.reduce((sum, node) => sum + 1 + countPlanNodes(node.children), 0)
}

function nodeToText(node: ImportPlanNode): string {
    const own = node.content.trim()
    const nested = node.children.map(child => `${child.title}：${nodeToText(child)}`).join('\n')
    return [own, nested].filter(Boolean).join('\n')
}

function renderPlanMarkdown(node: ImportPlanNode, level = 2): string {
    const heading = `${'#'.repeat(Math.max(2, Math.min(6, level)))} ${node.title}`
    const lines: string[] = [heading]
    const own = node.content.trim()
    if (own) lines.push(own)
    for (const child of node.children) lines.push(renderPlanMarkdown(child, level + 1))
    return lines.join('\n\n')
}

/** 把选中的 JSON 导入计划转换为可追加到 project.world_bible 的 Markdown 小节。 */
export function worldSectionsFromPlan(roots: ImportPlanRoot[]): string {
    return roots.map(root => renderPlanMarkdown(root.node, 2)).join('\n\n')
}

/** 把选中的 JSON 导入计划映射为世界观设定条目（每个根节点一条，子字段渲染为 Markdown 正文）。 */
export function worldSettingDraftsFromPlan(roots: ImportPlanRoot[]): Array<{title: string; content: string}> {
    return roots.map(root => {
        const own = root.node.content.trim()
        const body = root.node.children.map(child => renderPlanMarkdown(child, 3)).join('\n\n')
        return {
            title: root.node.title.trim().slice(0, 200) || '未命名设定',
            content: [own, body].filter(Boolean).join('\n\n').slice(0, 50000),
        }
    })
}

const ROLE_KEYS = new Set(['role', '身份', '身份定位', '角色', '定位'])
const PROFILE_KEYS = new Set(['profile', '档案', '简介', '人物简介', '概述'])

function looksLikeField(node: ImportPlanNode, keys: Set<string>, titles: string[]): boolean {
    return Boolean(node.fieldKey && keys.has(node.fieldKey)) || titles.includes(node.title)
}

/**
 * 把 JSON 导入计划映射为现有「人物与实体」的 GeneratedCharacter：
 * - 根节点标题 → name
 * - 身份/角色类字段 → role
 * - 档案/简介类字段 → profile 开头正文
 * - 其余字段 → profile 中的 Markdown 小节（人物页可编辑，素材树按标题解析展示）
 */
export function characterDraftsFromPlan(roots: ImportPlanRoot[]): GeneratedCharacter[] {
    return roots.map(root => {
        const children = root.node.children
        const roleNode = children.find(child => looksLikeField(child, ROLE_KEYS, ['身份', '身份定位', '角色', '定位']))
        const profileNode = children.find(child => looksLikeField(child, PROFILE_KEYS, ['档案', '简介', '人物简介', '概述']))
        const rest = children.filter(child => child !== roleNode && child !== profileNode)
        const role = roleNode ? nodeToText(roleNode).replace(/\s+/g, ' ').trim().slice(0, 60) : ''
        const parts: string[] = []
        if (profileNode) {
            const intro = nodeToText(profileNode)
            if (intro) parts.push(intro)
        }
        for (const child of rest) parts.push(renderPlanMarkdown(child, 2))
        return {
            name: root.node.title.trim().slice(0, 100),
            role,
            profile: parts.join('\n\n').slice(0, 20000),
            aliases: [],
            status: 'alive',
            current_state: {},
        }
    })
}
