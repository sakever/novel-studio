import {useEffect, useMemo, useState} from 'react'
import {ClipboardPaste, FileText} from 'lucide-react'
import {api, isConflict} from '@/lib/api'
import {flash} from '@/lib/toast'
import {Button} from '@/components/ui/button'
import type {Chapter} from '@/lib/types'
import type {MaterialNode, PromptTemplate} from '@/lib/prompt-workbench/types'
import {DEFAULT_MATERIAL_KINDS} from '@/lib/prompt-workbench/types'
import {getNodePath, getPreorder} from '@/lib/prompt-workbench/selection'
import {chapterDisplayName} from '@/lib/prompt-workbench/display'
import {cn} from '@/lib/utils'
import {fieldClass, helperClass, labelClass, selectClass, textareaClass} from './ui'

type TargetMode = 'none' | 'chapter_body_append' | 'chapter_body_replace' | 'chapter_outline_replace' | 'node_replace' | 'node_append' | 'new_node'

const ROOT_VALUE = '__root__'

const TARGET_OPTIONS: Array<[TargetMode, string]> = [
    ['none', '不写入（只查看 / 复制）'],
    ['chapter_body_append', '追加到当前章节正文'],
    ['chapter_body_replace', '替换当前章节正文'],
    ['chapter_outline_replace', '替换当前章节章纲'],
    ['node_replace', '替换指定素材节点内容'],
    ['node_append', '追加到指定素材节点内容'],
    ['new_node', '保存为新素材节点'],
]

type Props = {
    projectId: string
    template: PromptTemplate
    chapter: Chapter | null
    nodes: MaterialNode[]
    dirty: boolean
    appBusy?: string
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onRefreshMaterials: () => Promise<void>
    onNodeCreated?: (node: MaterialNode) => void
    onOpenDocument: () => void
}

/** 文本回填：粘贴 AI 输出，预览写前/写后，再确认写入章节或素材节点。 */
export default function TextBackfillForm(p: Props) {
    const {projectId, template, chapter, nodes, dirty} = p
    const [rawOutput, setRawOutput] = useState('')
    const [targetMode, setTargetMode] = useState<TargetMode>('none')
    const [targetNodeId, setTargetNodeId] = useState('')
    const [parentValue, setParentValue] = useState(ROOT_VALUE)
    const [newKind, setNewKind] = useState('其他')
    const [newTitle, setNewTitle] = useState(template.name)
    const [appliedKey, setAppliedKey] = useState('')
    const [localBusy, setLocalBusy] = useState('')
    const [error, setError] = useState('')

    useEffect(() => {
        const fallback = template.default_backfill
        const initial: TargetMode = fallback.mode === 'node_content_replace'
            ? 'node_replace'
            : fallback.mode === 'none' || fallback.mode === 'chapter_body_append' || fallback.mode === 'chapter_body_replace'
                || fallback.mode === 'chapter_outline_replace' || fallback.mode === 'new_node'
                ? fallback.mode
                : 'none'
        setRawOutput('')
        setTargetMode(initial)
        setTargetNodeId(fallback.mode === 'node_content_replace' && fallback.nodeId ? fallback.nodeId : (nodes[0]?.id || ''))
        setParentValue(fallback.mode === 'new_node' && fallback.parentId && nodes.some(node => node.id === fallback.parentId)
            ? fallback.parentId : ROOT_VALUE)
        setNewKind(fallback.mode === 'new_node' && fallback.kind ? fallback.kind : '其他')
        setNewTitle(template.name)
        setAppliedKey('')
        setLocalBusy('')
        setError('')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [template.id])

    const orderedNodes = useMemo(() => getPreorder(nodes), [nodes])
    const kindOptions = useMemo(() => {
        const kinds = new Set<string>([...DEFAULT_MATERIAL_KINDS, ...nodes.map(node => node.kind).filter(Boolean)])
        return Array.from(kinds)
    }, [nodes])

    const output = rawOutput.trim()
    const targetNode = nodes.find(node => node.id === targetNodeId) || null
    const parentId = parentValue === ROOT_VALUE ? null : parentValue

    let targetError = ''
    let targetLabel = '不写入'
    let resultPreview = ''
    let beforeChars = 0
    let afterChars = 0
    let chapterUpdate: Partial<Chapter> | null = null

    if (targetMode === 'chapter_body_append' || targetMode === 'chapter_body_replace' || targetMode === 'chapter_outline_replace') {
        if (!chapter) {
            targetError = '当前没有章节，请先在侧栏新建或选择章节。'
        } else if (dirty) {
            targetError = '当前章节有未保存修改，请先在「文档」中保存或放弃修改，再回填。'
        }
        if (chapter) {
            const chapterName = chapterDisplayName(chapter)
            if (targetMode === 'chapter_body_append') {
                beforeChars = chapter.body.replace(/\s/g, '').length
                resultPreview = [chapter.body.trim(), output].filter(Boolean).join('\n\n')
                afterChars = resultPreview.replace(/\s/g, '').length
                targetLabel = `追加到「${chapterName}」正文`
                chapterUpdate = {body: resultPreview}
            } else if (targetMode === 'chapter_body_replace') {
                beforeChars = chapter.body.replace(/\s/g, '').length
                resultPreview = output
                afterChars = resultPreview.replace(/\s/g, '').length
                targetLabel = `替换「${chapterName}」正文`
                chapterUpdate = {body: output}
            } else {
                beforeChars = chapter.outline.replace(/\s/g, '').length
                resultPreview = output
                afterChars = resultPreview.replace(/\s/g, '').length
                targetLabel = `替换「${chapterName}」章纲`
                chapterUpdate = {outline: output}
            }
        }
    } else if (targetMode === 'node_replace' || targetMode === 'node_append') {
        if (!targetNode) {
            targetError = '请选择要写入的素材节点。'
        } else if (targetMode === 'node_replace') {
            beforeChars = targetNode.content.replace(/\s/g, '').length
            resultPreview = output
            afterChars = resultPreview.replace(/\s/g, '').length
            targetLabel = `替换素材节点「${getNodePath(nodes, targetNode.id)}」内容`
        } else {
            beforeChars = targetNode.content.replace(/\s/g, '').length
            resultPreview = [targetNode.content.trim(), output].filter(Boolean).join('\n\n')
            afterChars = resultPreview.replace(/\s/g, '').length
            targetLabel = `追加到素材节点「${getNodePath(nodes, targetNode.id)}」内容`
        }
    } else if (targetMode === 'new_node') {
        if (!newTitle.trim()) targetError = '请填写新素材节点的标题。'
        resultPreview = output
        afterChars = output.replace(/\s/g, '').length
        targetLabel = `保存为新素材节点「${newTitle.trim() || '未命名'}」${parentId ? `（位于「${getNodePath(nodes, parentId)}」下）` : '（根级）'}`
    }

    const canApply = !!output && !targetError && targetMode !== 'none'
        && !localBusy && !p.appBusy
    const actionKey = JSON.stringify([targetMode, targetNodeId, parentValue, newKind, newTitle, output])
    const alreadyApplied = !!actionKey && appliedKey === actionKey

    const apply = async () => {
        if (!canApply || alreadyApplied) return
        const key = actionKey
        setLocalBusy('apply')
        setError('')
        try {
            if (targetMode === 'chapter_body_append' || targetMode === 'chapter_body_replace' || targetMode === 'chapter_outline_replace') {
                if (!chapterUpdate) return
                const saved = await p.onSaveChapter(chapterUpdate)
                if (!saved) throw new Error('章节保存未完成')
                setAppliedKey(key)
                flash(targetMode === 'chapter_body_append' ? '已追加到章节正文并保存'
                    : targetMode === 'chapter_body_replace' ? '已替换章节正文并保存' : '已替换章节章纲并保存')
            } else if (targetMode === 'node_replace' || targetMode === 'node_append') {
                if (!targetNode) return
                await api.updateMaterial(projectId, targetNode.id, {
                    expected_revision: targetNode.updated_at,
                    content: resultPreview,
                })
                await p.onRefreshMaterials()
                setAppliedKey(key)
                flash('已写入素材节点')
            } else if (targetMode === 'new_node') {
                const created = await api.createMaterial(projectId, {
                    parent_id: parentId,
                    kind: newKind.trim() || '其他',
                    title: newTitle.trim(),
                    content: output,
                })
                await p.onRefreshMaterials()
                p.onNodeCreated?.(created)
                setAppliedKey(key)
                flash('已保存为新素材节点')
            }
        } catch (e) {
            if (isConflict(e) && chapterUpdate) return
            const message = e instanceof Error ? e.message : '回填失败'
            setError(message)
            flash(message, 'error')
            if (isConflict(e)) await p.onRefreshMaterials()
        } finally {
            setLocalBusy('')
        }
    }

    return <div className="space-y-4">
        <label className="grid gap-1.5">
            <span className={labelClass}>粘贴 AI 输出文本</span>
            <textarea value={rawOutput} rows={7} aria-label="粘贴 AI 输出文本"
                      className={cn(textareaClass, 'min-h-36 font-serif')}
                      placeholder="把网页 AI 生成的正文粘贴到这里，然后在下面选择回填目标…"
                      onChange={event => { setRawOutput(event.target.value); setError('') }}/>
        </label>

        <div className="grid gap-2">
            <label className="grid gap-1.5">
                <span className={labelClass}>回填目标</span>
                <select value={targetMode} className={selectClass} aria-label="回填目标"
                        onChange={event => {
                            const next = event.target.value as TargetMode
                            setTargetMode(next)
                            if ((next === 'node_replace' || next === 'node_append') && !targetNodeId) {
                                setTargetNodeId(nodes[0]?.id || '')
                            }
                            if (next === 'new_node' && !newTitle.trim()) setNewTitle(template.name)
                        }}>
                    {TARGET_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>

            {(targetMode === 'node_replace' || targetMode === 'node_append') && (
                <label className="grid gap-1.5">
                    <span className={labelClass}>目标素材节点</span>
                    <select value={targetNodeId} className={selectClass} aria-label="目标素材节点"
                            onChange={event => setTargetNodeId(event.target.value)}>
                        <option value="" disabled>选择素材节点</option>
                        {!targetNode && targetNodeId && <option value={targetNodeId}>（节点已不存在）</option>}
                        {orderedNodes.map(node => (
                            <option key={node.id} value={node.id}>{getNodePath(nodes, node.id)}</option>
                        ))}
                    </select>
                </label>
            )}

            {targetMode === 'new_node' && (
                <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1.5">
                        <span className={labelClass}>新节点标题</span>
                        <input value={newTitle} className={fieldClass} onChange={event => setNewTitle(event.target.value)}/>
                    </label>
                    <label className="grid gap-1.5">
                        <span className={labelClass}>类型（kind）</span>
                        <input value={newKind} list="backfill-kind-options" className={fieldClass}
                               onChange={event => setNewKind(event.target.value)}/>
                        <datalist id="backfill-kind-options">
                            {kindOptions.map(item => <option key={item} value={item}/>)}
                        </datalist>
                    </label>
                    <label className="grid gap-1.5 sm:col-span-2">
                        <span className={labelClass}>父节点</span>
                        <select value={parentValue} className={selectClass} onChange={event => setParentValue(event.target.value)}>
                            <option value={ROOT_VALUE}>根级（无父节点）</option>
                            {orderedNodes.map(node => (
                                <option key={node.id} value={node.id}>{getNodePath(nodes, node.id)}</option>
                            ))}
                        </select>
                    </label>
                </div>
            )}

            {targetMode !== 'none' && (targetMode.startsWith('chapter') && chapter) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-panel-raised/40 px-3 py-2 type-caption text-muted-foreground">
                    <span>{chapterDisplayName(chapter)}</span>
                    <button type="button" className="text-primary hover:underline" onClick={p.onOpenDocument}>打开文档</button>
                </div>
            )}
        </div>

        {targetError && <p role="status" className="rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">{targetError}</p>}
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/[0.06] px-3 py-2 type-caption text-destructive">{error}</p>}

        {alreadyApplied && (
            <div className="space-y-1 rounded-md border border-moss/30 bg-moss/[0.08] p-3">
                <p className="type-caption font-medium text-moss">已回填：{targetLabel}</p>
                <p className={helperClass}>修改粘贴文本或回填目标后，可再次应用。</p>
            </div>
        )}

        {!alreadyApplied && output && targetMode !== 'none' && (
            <div className="space-y-2 rounded-md border border-line bg-panel-raised/40 p-3">
                <div className="flex items-start gap-2">
                    <FileText size={15} className="mt-0.5 shrink-0 text-primary"/>
                    <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="type-body font-medium text-foreground/90">{targetLabel}</p>
                        <p className={helperClass}>
                            写入前 {beforeChars} 字 → 写入后 {afterChars} 字
                            {targetMode === 'chapter_body_append' || targetMode === 'node_append'
                                ? '（追加）' : targetMode === 'new_node' ? '（新建）' : '（替换）'}
                        </p>
                    </div>
                </div>
                <details open>
                    <summary className="cursor-pointer type-caption text-muted-foreground">写入后的文本预览</summary>
                    <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-background/40 p-2.5 font-serif type-body text-foreground/90">
                        {resultPreview || '（空）'}
                    </pre>
                </details>
            </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={helperClass}>
                {targetMode === 'none' ? '当前选择不写入；可复制正文后手动处理。' : '回填前请确认预览；章节保存仍受乐观并发保护。'}
            </span>
            <Button type="button" size="sm" disabled={!canApply || alreadyApplied} onClick={() => void apply()}>
                <ClipboardPaste size={14}/>
                {alreadyApplied ? '已回填' : localBusy ? '回填中…' : '确认回填'}
            </Button>
        </div>
    </div>
}
