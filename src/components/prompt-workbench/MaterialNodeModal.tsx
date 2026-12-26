import {useEffect, useMemo, useState} from 'react'
import {ArrowDown, ArrowUp, Plus, Trash2} from 'lucide-react'
import {api, isConflict} from '@/lib/api'
import {flash} from '@/lib/toast'
import {Button} from '@/components/ui/button'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import type {MaterialNode} from '@/lib/prompt-workbench/types'
import {DEFAULT_MATERIAL_KINDS} from '@/lib/prompt-workbench/types'
import {childrenByParent, getDescendantIds} from '@/lib/prompt-workbench/selection'
import {cn} from '@/lib/utils'
import {fieldClass, labelClass, selectClass, textareaClass} from './ui'

export type MaterialModalState =
    | {mode: 'create'; parentId: string | null; kind?: string}
    | {mode: 'edit'; nodeId: string}

type Props = {
    open: boolean
    projectId: string
    nodes: MaterialNode[]
    state: MaterialModalState | null
    onStateChange: (state: MaterialModalState) => void
    onClose: () => void
    onSaved: (node: MaterialNode, mode: 'create' | 'edit') => void
    onDeleted: (nodeId: string) => void
    onReload: () => Promise<void>
}

const ROOT_VALUE = '__root__'

/** 新建/编辑素材节点：父节点移动、上下排序、删除确认与 409 处理。 */
export default function MaterialNodeModal(p: Props) {
    const {open, nodes, state, projectId} = p
    const editing = state?.mode === 'edit' ? nodes.find(node => node.id === state.nodeId) || null : null

    const [parentId, setParentId] = useState<string | null>(null)
    const [kind, setKind] = useState('其他')
    const [title, setTitle] = useState('')
    const [content, setContent] = useState('')
    const [busy, setBusy] = useState('')
    const [error, setError] = useState('')
    const [confirmDelete, setConfirmDelete] = useState(false)

    useEffect(() => {
        if (!open || !state) return
        if (state.mode === 'edit') {
            const node = nodes.find(item => item.id === state.nodeId)
            if (!node) {
                p.onClose()
                return
            }
            setParentId(node.parent_id)
            setKind(node.kind || '其他')
            setTitle(node.title)
            setContent(node.content)
        } else {
            setParentId(state.parentId)
            setKind(state.kind || '其他')
            setTitle('')
            setContent('')
        }
        setBusy('')
        setError('')
        setConfirmDelete(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, state])

    const kindOptions = useMemo(() => {
        const kinds = new Set<string>([...DEFAULT_MATERIAL_KINDS, ...nodes.map(node => node.kind).filter(Boolean)])
        return Array.from(kinds)
    }, [nodes])

    const parentOptions = useMemo(() => {
        const children = childrenByParent(nodes)
        const excluded = editing ? new Set([editing.id, ...getDescendantIds(nodes, editing.id)]) : new Set<string>()
        const options: Array<{id: string; label: string}> = []
        const walk = (parent: string | null, depth: number) => {
            for (const node of children.get(parent) || []) {
                if (excluded.has(node.id)) continue
                options.push({id: node.id, label: `${'　'.repeat(depth)}${node.title || '（未命名）'}`})
                walk(node.id, depth + 1)
            }
        }
        walk(null, 0)
        return options
    }, [nodes, editing])

    const descendantCount = editing ? getDescendantIds(nodes, editing.id).length : 0

    const siblings = useMemo(() => {
        if (!editing) return []
        return childrenByParent(nodes).get(editing.parent_id) || []
    }, [nodes, editing])
    const siblingIndex = editing ? siblings.findIndex(node => node.id === editing.id) : -1

    const dirty = editing
        ? title !== editing.title || kind !== (editing.kind || '其他') || content !== editing.content || parentId !== editing.parent_id
        : !!(title.trim() || content.trim())

    const requestClose = () => {
        if (busy) return
        if (dirty && !window.confirm('放弃未保存的节点修改？')) return
        p.onClose()
    }

    const save = async () => {
        if (!title.trim()) {
            setError('请填写节点标题')
            return
        }
        setBusy('save')
        setError('')
        try {
            if (editing) {
                const updated = await api.updateMaterial(projectId, editing.id, {
                    expected_revision: editing.updated_at,
                    parent_id: parentId,
                    kind: kind.trim() || '其他',
                    title: title.trim(),
                    content,
                })
                p.onSaved(updated, 'edit')
                flash('素材节点已保存')
            } else {
                const created = await api.createMaterial(projectId, {
                    parent_id: parentId,
                    kind: kind.trim() || '其他',
                    title: title.trim(),
                    content,
                })
                p.onSaved(created, 'create')
                flash('素材节点已创建')
            }
            p.onClose()
        } catch (e) {
            const message = e instanceof Error ? e.message : '保存素材节点失败'
            if (isConflict(e)) {
                flash(message, 'error')
                await p.onReload()
            } else {
                setError(message)
                flash(message, 'error')
            }
        } finally {
            setBusy('')
        }
    }

    const move = async (direction: -1 | 1) => {
        if (!editing) return
        const targetIndex = siblingIndex + direction
        if (siblingIndex < 0 || targetIndex < 0 || targetIndex >= siblings.length) return
        const ordered = siblings.map(node => node.id)
        ;[ordered[siblingIndex], ordered[targetIndex]] = [ordered[targetIndex], ordered[siblingIndex]]
        setBusy('move')
        try {
            await api.reorderMaterials(projectId, {parent_id: editing.parent_id, ordered_ids: ordered})
            await p.onReload()
        } catch (e) {
            flash(e instanceof Error ? e.message : '调整顺序失败', 'error')
        } finally {
            setBusy('')
        }
    }

    const remove = async () => {
        if (!editing) return
        setBusy('delete')
        try {
            const result = await api.deleteMaterial(projectId, editing.id)
            flash(result.deleted_count > 1 ? `已删除节点及 ${result.deleted_count - 1} 个子节点` : '素材节点已删除')
            p.onDeleted(editing.id)
            p.onClose()
        } catch (e) {
            const message = e instanceof Error ? e.message : '删除素材节点失败'
            flash(message, 'error')
            if (isConflict(e)) await p.onReload()
        } finally {
            setBusy('')
        }
    }

    return <Dialog open={open && !!state} onOpenChange={next => { if (!next) requestClose() }}>
        <DialogContent className="max-w-2xl">
            <DialogHeader>
                <DialogTitle>{editing ? '编辑素材节点' : '新建素材节点'}</DialogTitle>
                <DialogDescription>
                    {editing ? '修改节点内容、类型或父节点；保存后立即影响后续拼接。' : '节点类型由你决定，可自由建立层级与自定义字段。'}
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="grid content-start gap-1.5">
                        <span className={labelClass}>父节点</span>
                        <select value={parentId ?? ROOT_VALUE} disabled={!!busy}
                                className={selectClass}
                                onChange={event => setParentId(event.target.value === ROOT_VALUE ? null : event.target.value)}>
                            <option value={ROOT_VALUE}>根级（无父节点）</option>
                            {parentOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                        </select>
                    </label>
                    <label className="grid content-start gap-1.5">
                        <span className={labelClass}>类型（kind）</span>
                        <input value={kind} list="material-kind-options" disabled={!!busy}
                               className={fieldClass} placeholder="背景 / 人物 / 示例…"
                               onChange={event => setKind(event.target.value)}/>
                        <datalist id="material-kind-options">
                            {kindOptions.map(item => <option key={item} value={item}/>)}
                        </datalist>
                    </label>
                </div>

                <label className="grid gap-1.5">
                    <span className={labelClass}>标题</span>
                    <input value={title} disabled={!!busy} autoFocus
                           className={fieldClass} placeholder="例如：林舟 / 后院 / 潮汐历法"
                           onChange={event => setTitle(event.target.value)}/>
                </label>

                <label className="grid gap-1.5">
                    <span className={labelClass}>正文</span>
                    <textarea value={content} rows={11} disabled={!!busy}
                              className={cn(textareaClass, 'min-h-56 font-serif')}
                              placeholder="写下这个节点要传给 AI 的内容；文件夹型节点可以留空。"
                              onChange={event => setContent(event.target.value)}/>
                </label>

                {error && <p role="alert" className="type-caption text-destructive">{error}</p>}

                {confirmDelete && editing && (
                    <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/[0.06] p-3">
                        <p className="type-body text-foreground/90">
                            删除「{editing.title || '未命名'}」{descendantCount > 0 ? `及其 ${descendantCount} 个子节点` : ''}？此操作不可恢复。
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="destructive" size="sm" disabled={!!busy} onClick={() => void remove()}>
                                {busy === 'delete' ? '删除中…' : '确认删除'}
                            </Button>
                            <Button variant="outline" size="sm" disabled={!!busy} onClick={() => setConfirmDelete(false)}>取消</Button>
                        </div>
                    </div>
                )}
            </div>

            <DialogFooter className="flex-wrap sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                    {editing && !confirmDelete && <>
                        <Button variant="outline" size="sm" disabled={!!busy || siblingIndex <= 0}
                                onClick={() => void move(-1)} title="在同级中上移">
                            <ArrowUp size={14}/>上移
                        </Button>
                        <Button variant="outline" size="sm"
                                disabled={!!busy || siblingIndex < 0 || siblingIndex >= siblings.length - 1}
                                onClick={() => void move(1)} title="在同级中下移">
                            <ArrowDown size={14}/>下移
                        </Button>
                        <Button variant="outline" size="sm" disabled={!!busy}
                                onClick={() => p.onStateChange({mode: 'create', parentId: editing.id, kind: editing.kind})}>
                            <Plus size={14}/>添加子节点
                        </Button>
                        <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setConfirmDelete(true)}
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                            <Trash2 size={14}/>删除
                        </Button>
                    </>}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button variant="outline" size="sm" disabled={!!busy} onClick={requestClose}>取消</Button>
                    <Button size="sm" disabled={!!busy} onClick={() => void save()}>
                        {busy === 'save' ? '保存中…' : editing ? '保存修改' : '创建节点'}
                    </Button>
                </div>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
