import {useEffect, useState} from 'react'
import {AlertTriangle, Braces, Check, ClipboardPaste, Trash2} from 'lucide-react'
import {api} from '@/lib/api'
import {flash} from '@/lib/toast'
import {Button} from '@/components/ui/button'
import type {PromptTemplate} from '@/lib/prompt-workbench/types'
import {
    buildImportPlan, characterDraftsFromPlan, countPlanNodes, extractJson, validateJsonValue,
    worldSettingDraftsFromPlan,
    type ImportPlan, type ImportPlanNode, type ValidationIssue,
} from '@/lib/prompt-workbench/json-import'
import {cn} from '@/lib/utils'
import {badgeClass, helperClass, labelClass, textareaClass} from './ui'

type Props = {
    projectId: string
    template: PromptTemplate
    onRefreshSources: () => Promise<void>
    onImported?: (highlightNodeIds: string[]) => void
}

type ParseState =
    | {kind: 'idle'}
    | {kind: 'error'; message: string}
    | {kind: 'invalid'; errors: ValidationIssue[]; warnings: ValidationIssue[]}
    | {kind: 'ready'; plan: ImportPlan; warnings: ValidationIssue[]}

function excerpt(text: string): string {
    const flat = text.replace(/\s+/g, ' ').trim()
    return flat.length > 90 ? `${flat.slice(0, 90)}…` : flat
}

function PlanNodePreview({node}: {node: ImportPlanNode}) {
    if (!node.children.length) {
        return <p className="type-caption text-muted-foreground">（没有子字段）</p>
    }
    return <ul className="space-y-1.5">
        {node.children.map((child, index) => (
            <li key={index}>
                <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className={badgeClass}>{child.kind}</span>
                    <span className="type-caption font-medium text-foreground/90">{child.title}</span>
                    {child.content && (
                        <span className="min-w-0 break-words type-caption text-muted-foreground">：{excerpt(child.content)}</span>
                    )}
                </div>
                {child.children.length > 0 && (
                    <div className="ml-2 mt-1 border-l border-line pl-2.5">
                        <PlanNodePreview node={child}/>
                    </div>
                )}
            </li>
        ))}
    </ul>
}

function IssueList({title, issues, tone}: {title: string; issues: ValidationIssue[]; tone: 'error' | 'warning'}) {
    if (!issues.length) return null
    const color = tone === 'error' ? 'border-destructive/40 bg-destructive/[0.06] text-destructive' : 'border-amber/30 bg-amber/[0.06] text-amber'
    return <div className={cn('space-y-1 rounded-md border p-3', color)}>
        <p className="type-caption font-medium">{title}</p>
        <ul className="list-disc space-y-0.5 pl-5 type-caption">
            {issues.map((issue, index) => (
                <li key={index}><span className="font-mono">{issue.path}</span> · {issue.message}</li>
            ))}
        </ul>
    </div>
}

/**
 * JSON 回填：解析校验后按模板的 json_target 写入现有数据来源：
 * - character：保存为人物档案（人物与实体 + 记忆中心）
 * - world_setting：保存为世界观设定条目（世界运行规则分类）
 */
export default function JsonBackfillForm(p: Props) {
    const {projectId, template} = p
    const [rawOutput, setRawOutput] = useState('')
    const [parseState, setParseState] = useState<ParseState>({kind: 'idle'})
    const [selected, setSelected] = useState<Set<string>>(new Set())
    const [importedIds, setImportedIds] = useState<Set<string>>(new Set())
    const [localBusy, setLocalBusy] = useState('')
    const [error, setError] = useState('')
    const [successMessage, setSuccessMessage] = useState('')

    const target = template.json_target === 'character' ? 'character' : 'world_setting'
    const targetClass = target === 'character' ? '位' : '条'

    useEffect(() => {
        setRawOutput('')
        setParseState({kind: 'idle'})
        setSelected(new Set())
        setImportedIds(new Set())
        setLocalBusy('')
        setError('')
        setSuccessMessage('')
    }, [template.id])

    const plan = parseState.kind === 'ready' ? parseState.plan : null
    const selectedRoots = plan ? plan.roots.filter(root => selected.has(root.tempId)) : []
    const eligibleRoots = selectedRoots.filter(root => !importedIds.has(root.tempId))
    const selectedCount = countPlanNodes(selectedRoots.map(root => root.node))
    const hasImported = importedIds.size > 0
    const tooManyCharacters = target === 'character' && eligibleRoots.length > 10
    const canImport = eligibleRoots.length > 0 && !localBusy && !tooManyCharacters

    const parseAndValidate = () => {
        setError('')
        setSuccessMessage('')
        setImportedIds(new Set())
        setSelected(new Set())
        if (!rawOutput.trim()) {
            setParseState({kind: 'error', message: '请先粘贴 AI 输出的 JSON 内容'})
            return
        }
        const schema = template.schema
        if (!schema) {
            setParseState({kind: 'error', message: '当前模板没有定义 JSON 字段树，请先编辑模板。'})
            return
        }
        const extracted = extractJson(rawOutput)
        if (!extracted.ok) {
            setParseState({kind: 'error', message: extracted.error})
            return
        }
        const validation = validateJsonValue(schema, extracted.value)
        if (validation.errors.length) {
            setParseState({kind: 'invalid', errors: validation.errors, warnings: validation.warnings})
            return
        }
        const nextPlan = buildImportPlan(schema, extracted.value, template.title_field_key)
        if (!nextPlan.roots.length) {
            setParseState({
                kind: 'invalid',
                errors: [{path: '$', message: target === 'character' ? '没有可保存的人物（JSON 数组为空）' : '没有可导入的设定（JSON 数组为空）'}],
                warnings: validation.warnings,
            })
            return
        }
        setParseState({kind: 'ready', plan: nextPlan, warnings: validation.warnings})
        setSelected(new Set(nextPlan.roots.map(root => root.tempId)))
    }

    const toggleRoot = (tempId: string) => {
        if (importedIds.has(tempId)) return
        setSelected(prev => {
            const next = new Set(prev)
            if (next.has(tempId)) next.delete(tempId)
            else next.add(tempId)
            return next
        })
    }

    const importNow = async () => {
        if (!plan || !eligibleRoots.length || tooManyCharacters) return
        setLocalBusy('import')
        setError('')
        setSuccessMessage('')
        try {
            if (target === 'character') {
                const characters = characterDraftsFromPlan(eligibleRoots)
                const saved = await api.saveCharacters(projectId, characters)
                const imported = new Set(importedIds)
                eligibleRoots.forEach(root => imported.add(root.tempId))
                setImportedIds(imported)
                await p.onRefreshSources()
                const highlightIds = Array.isArray(saved)
                    ? saved.map(character => `character:${character.id}`)
                    : []
                p.onImported?.(highlightIds)
                const message = `已保存 ${eligibleRoots.length} 位人物到「人物与实体」，同时会出现在记忆中心`
                setSuccessMessage(message)
                flash(`已保存 ${eligibleRoots.length} 位人物档案`)
            } else {
                const drafts = worldSettingDraftsFromPlan(eligibleRoots)
                const saved = await api.saveWorldSettingsBatch(projectId, drafts.map(draft => ({
                    category: 'rules',
                    parent_id: null,
                    title: draft.title,
                    content: draft.content,
                }))) as Array<{id?: string}>
                const imported = new Set(importedIds)
                eligibleRoots.forEach(root => imported.add(root.tempId))
                setImportedIds(imported)
                await p.onRefreshSources()
                p.onImported?.(Array.isArray(saved) ? saved.map(item => `world:setting:${item.id}`) : [])
                const message = `已保存 ${eligibleRoots.length} 条设定到「世界运行规则」分类（可在世界观设定页继续编辑或添加子节点）`
                setSuccessMessage(message)
                flash(`已写入 ${eligibleRoots.length} 条世界观设定`)
            }
        } catch (e) {
            const message = e instanceof Error ? e.message : '回填失败'
            setError(message)
            flash(message, 'error')
        } finally {
            setLocalBusy('')
        }
    }

    if (!template.schema) {
        return <p className="rounded-md border border-amber/30 bg-amber/[0.08] p-3 type-caption text-amber">
            当前模板标记为 JSON 输出，但没有字段树。请点击「编辑」补全字段树后再使用 JSON 回填。
        </p>
    }

    return <div className="space-y-4">
        <div className="rounded-md border border-line bg-panel-raised/40 px-3 py-2 type-caption text-muted-foreground">
            回填目标：{target === 'character'
                ? '人物档案（保存后出现在「人物与实体」和「记忆中心」；档案字段按 Markdown 小节保存）'
                : '世界观设定（每条保存为「世界运行规则」下的结构化设定条目）'}
        </div>

        <label className="grid gap-1.5">
            <span className={labelClass}>粘贴 AI 输出 JSON</span>
            <textarea value={rawOutput} rows={8} aria-label="粘贴 AI 输出 JSON" spellCheck={false}
                      className={cn(textareaClass, 'min-h-40 font-mono type-caption leading-relaxed')}
                      placeholder={'支持纯 JSON、Markdown 代码围栏，或 JSON 前后带说明文字。\n例如：```json\\n[{...}]\\n```'}
                      onChange={event => {
                          setRawOutput(event.target.value)
                          setParseState({kind: 'idle'})
                          setSelected(new Set())
                          setImportedIds(new Set())
                          setError('')
                          setSuccessMessage('')
                      }}/>
        </label>

        <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!rawOutput.trim() || !!localBusy} onClick={parseAndValidate}>
                <Braces size={14}/>解析并校验
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={!rawOutput || !!localBusy}
                    onClick={() => {
                        setRawOutput('')
                        setParseState({kind: 'idle'})
                        setSelected(new Set())
                        setImportedIds(new Set())
                        setError('')
                        setSuccessMessage('')
                    }}>
                <Trash2 size={14}/>清空
            </Button>
            <span className={helperClass}>未知字段会提示并忽略</span>
        </div>

        {parseState.kind === 'error' && (
            <div role="alert" className="space-y-1 rounded-md border border-destructive/40 bg-destructive/[0.06] p-3">
                <p className="type-caption font-medium text-destructive">无法解析 JSON，未写入任何数据</p>
                <p className="type-caption text-destructive">{parseState.message}</p>
            </div>
        )}

        {parseState.kind === 'invalid' && (
            <>
                <IssueList title="校验未通过，未写入任何数据" issues={parseState.errors} tone="error"/>
                <IssueList title="校验提示" issues={parseState.warnings} tone="warning"/>
            </>
        )}

        {parseState.kind === 'ready' && plan && (
            <>
                <IssueList title="字段提示" issues={parseState.warnings} tone="warning"/>

                <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={labelClass}>回填预览（可逐个勾选）</span>
                        <span className="type-caption text-muted-foreground">
                            已选 {selectedRoots.length} / {plan.roots.length} {targetClass} · 共 {selectedCount} 个字段节点
                        </span>
                    </div>
                    <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-0.5">
                        {plan.roots.map(root => {
                            const imported = importedIds.has(root.tempId)
                            const checked = selected.has(root.tempId)
                            const nodeCount = countPlanNodes([root.node])
                            return <div key={root.tempId}
                                        className={cn('space-y-2 rounded-md border p-2.5',
                                            imported ? 'border-moss/30 bg-moss/[0.06]' : 'border-line bg-panel-raised/40')}>
                                <label className="flex items-start gap-2">
                                    <input type="checkbox" checked={checked} disabled={imported}
                                           className="mt-1 size-4 shrink-0 accent-primary"
                                           onChange={() => toggleRoot(root.tempId)}/>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <strong className="type-body font-medium">{root.node.title}</strong>
                                            <span className={badgeClass}>{root.node.kind}</span>
                                            <span className="type-caption text-muted-foreground">{nodeCount} 个字段节点</span>
                                            {imported && (
                                                <span className="inline-flex items-center gap-0.5 type-caption text-moss">
                                                    <Check size={12}/>{target === 'character' ? '已保存' : '已写入'}
                                                </span>
                                            )}
                                        </span>
                                    </span>
                                </label>
                                <div className="ml-6">
                                    <PlanNodePreview node={root.node}/>
                                </div>
                            </div>
                        })}
                    </div>
                </div>

                {tooManyCharacters && (
                    <p role="status" className="rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">
                        一次最多保存 10 位人物，请减少勾选后分批保存。
                    </p>
                )}
                {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/[0.06] px-3 py-2 type-caption text-destructive">{error}</p>}
                {successMessage && (
                    <p role="status" className="rounded-md border border-moss/30 bg-moss/[0.08] px-3 py-2 type-caption text-moss">
                        {successMessage}
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={helperClass}>
                        {hasImported && !eligibleRoots.length
                            ? '本次可回填项已全部写入；修改原文或重新解析可再次回填。'
                            : target === 'character'
                                ? '确认后以现有批量接口保存人物档案；人物会进入人物与实体页。'
                                : '确认后保存为「世界运行规则」分类下的设定条目；可继续在世界观设定页添加子节点。'}
                    </span>
                    <Button type="button" size="sm" disabled={!canImport} onClick={() => void importNow()}>
                        {localBusy === 'import'
                            ? (target === 'character' ? '保存中…' : '写入中…')
                            : eligibleRoots.length > 0
                                ? <><ClipboardPaste size={14}/>{target === 'character' ? `保存 ${eligibleRoots.length} 位人物` : `写入 ${eligibleRoots.length} 条设定`}</>
                                : <><Check size={14}/>{target === 'character' ? '已保存' : '已写入'}</>}
                    </Button>
                </div>
            </>
        )}

        {parseState.kind === 'idle' && (
            <p className={cn(helperClass, 'flex items-start gap-1.5 rounded-md border border-line bg-panel-raised/30 p-3')}>
                <AlertTriangle size={14} className="mt-0.5 shrink-0"/>
                先粘贴 JSON 并点击「解析并校验」。只有校验通过并确认后，才会写入人物档案或世界观设定。
            </p>
        )}
    </div>
}
