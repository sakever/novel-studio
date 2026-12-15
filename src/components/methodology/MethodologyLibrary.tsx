import {useEffect, useState} from 'react'
import type {FormEvent} from 'react'
import {ChevronDown, Pencil, Plus, Trash2} from 'lucide-react'
import {AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle} from '@/components/ui/alert-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {api} from '@/lib/api'
import {cn} from '@/lib/utils'
import type {Methodology} from '@/lib/types'

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'

type Draft = {
    title: string;
    category: string;
    genres: string;
    summary: string;
    source_note: string;
    content: string;
    enabled: boolean
}

const toDraft = (item: Methodology): Draft => ({
    title: item.title, category: item.category, genres: item.genres.join('、'),
    summary: item.summary, source_note: item.source_note, content: item.content, enabled: item.enabled,
})

const EMPTY_DRAFT: Draft = {title: '', category: '自定义方法', genres: '', summary: '', source_note: '', content: '', enabled: true}

const toPayload = (draft: Draft) => ({
    title: draft.title.trim(),
    category: draft.category.trim(),
    summary: draft.summary.trim(),
    source_note: draft.source_note.trim(),
    content: draft.content,
    genres: draft.genres.split(/[、,，\s]+/).map(s => s.trim()).filter(Boolean),
    enabled: draft.enabled,
})

function Form({initial, submitLabel, busy, onSubmit, onCancel}: {
    initial: Draft;
    submitLabel: string;
    busy: boolean;
    onSubmit: (draft: Draft) => void;
    onCancel: () => void
}) {
    const [draft, setDraft] = useState(initial)
    return <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(draft) }} className="space-y-3">
        <fieldset disabled={busy} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">标题</span>
                    <input required maxLength={120} value={draft.title} className={fieldClass}
                           onChange={e => setDraft({...draft, title: e.target.value})}/>
                </label>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">分类</span>
                    <input maxLength={60} value={draft.category} className={fieldClass}
                           onChange={e => setDraft({...draft, category: e.target.value})}/>
                </label>
            </div>
            <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">适用题材（顿号或逗号分隔，留空表示通用）</span>
                <input value={draft.genres} className={fieldClass} placeholder="例如 修仙、玄幻"
                       onChange={e => setDraft({...draft, genres: e.target.value})}/>
            </label>
            <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">一句话说明</span>
                <input maxLength={200} value={draft.summary} className={fieldClass}
                       onChange={e => setDraft({...draft, summary: e.target.value})}/>
            </label>
            <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">创作指导</span>
                <textarea rows={10} maxLength={12000} required value={draft.content} className={fieldClass + ' font-serif'}
                          onChange={e => setDraft({...draft, content: e.target.value})}/>
            </label>
            <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">来源说明（可选）</span>
                <input maxLength={200} value={draft.source_note} className={fieldClass}
                       onChange={e => setDraft({...draft, source_note: e.target.value})}/>
            </label>
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.enabled} onChange={e => setDraft({...draft, enabled: e.target.checked})}/>
                <span>启用（生成时注入上下文）</span>
            </label>
            <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={busy || !draft.title.trim() || !draft.content.trim()}>
                    {busy ? '正在保存…' : submitLabel}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={onCancel}>取消</Button>
            </div>
        </fieldset>
    </form>
}

function Entry({item, onChange, onDelete}: {
    item: Methodology;
    onChange: (item: Methodology) => void;
    onDelete: (id: string) => void
}) {
    const [open, setOpen] = useState(false)
    const [editing, setEditing] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const [confirmDelete, setConfirmDelete] = useState(false)

    const toggle = async () => {
        if (busy) return
        setBusy(true); setError(''); setNotice('')
        try {
            onChange(await api.patchMethodology(item.id, {enabled: !item.enabled}) as Methodology)
            setNotice(item.enabled ? '已停用' : '已启用')
        } catch (err) {
            setError(err instanceof Error ? err.message : '操作失败')
        } finally {
            setBusy(false)
        }
    }

    const save = async (draft: Draft) => {
        setBusy(true); setError(''); setNotice('')
        try {
            onChange(await api.patchMethodology(item.id, toPayload(draft)) as Methodology)
            setEditing(false)
            setNotice('已保存')
        } catch (err) {
            setError(err instanceof Error ? err.message : '保存失败')
        } finally {
            setBusy(false)
        }
    }

    const remove = async () => {
        setBusy(true); setError(''); setNotice('')
        try {
            await api.deleteMethodology(item.id)
            onDelete(item.id)
        } catch (err) {
            setError(err instanceof Error ? err.message : '删除失败')
            setBusy(false)
            setConfirmDelete(false)
        }
    }

    return <div className="rounded-lg border border-line bg-panel">
        <div className="flex items-center gap-2 px-4 py-3">
            <button type="button" onClick={() => setOpen(o => !o)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <ChevronDown size={15} className={cn('shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}/>
                <span className="min-w-0 flex-1">
                    <strong className="block truncate font-serif">{item.title}</strong>
                    <small className="block truncate text-xs text-muted-foreground">{item.summary}</small>
                </span>
            </button>
            <Badge variant="outline"
                   className={cn('shrink-0 text-[11px]', item.enabled ? 'border-moss/40 text-moss' : 'text-muted-foreground')}>
                {item.enabled ? '已启用' : '已停用'}
            </Badge>
            <Button variant="outline" size="sm" disabled={busy} onClick={toggle}>
                {item.enabled ? '停用' : '启用'}
            </Button>
            <Button variant="ghost" size="icon" title="编辑" disabled={busy}
                    onClick={() => { setEditing(true); setOpen(true); setError(''); setNotice('') }}>
                <Pencil size={15}/>
            </Button>
            <Button variant="ghost" size="icon" title="删除" disabled={busy}
                    onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15}/>
            </Button>
        </div>
        {open && <div className="space-y-3 border-t border-line px-4 py-3">
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            {notice && <p role="status" className="text-xs text-moss">{notice}</p>}
            {item.genres.length > 0 && <p className="text-xs text-muted-foreground">适用题材：{item.genres.join('、')}</p>}
            {item.source_note && <p className="text-xs text-muted-foreground">{item.source_note}</p>}
            {editing
                ? <Form initial={toDraft(item)} submitLabel="保存" busy={busy} onSubmit={save} onCancel={() => setEditing(false)}/>
                : <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-3 py-2.5 font-serif text-[13px] leading-relaxed">{item.content}</pre>}
        </div>}
        <AlertDialog open={confirmDelete} onOpenChange={open => !open && setConfirmDelete(false)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>删除方法「{item.title}」？</AlertDialogTitle>
                    <AlertDialogDescription>删除后无法恢复，生成时也不再注入该方法的指导。</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" disabled={busy} onClick={remove}>删除</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
}

export default function MethodologyLibrary() {
    const [items, setItems] = useState<Methodology[] | null>(null)
    const [error, setError] = useState('')
    const [attempt, setAttempt] = useState(0)
    const [creating, setCreating] = useState(false)
    const [busy, setBusy] = useState(false)
    const [formError, setFormError] = useState('')

    useEffect(() => {
        const controller = new AbortController()
        api.listMethodologies()
            .then(data => { if (!controller.signal.aborted) setItems(data as Methodology[]) })
            .catch(err => {
                if (!controller.signal.aborted) {
                    setError(err instanceof TypeError || err.message.includes('无法连接')
                        ? '无法连接本地服务，请确认 Novel Studio 已启动后重试。' : err.message)
                }
            })
        return () => controller.abort()
    }, [attempt])

    const create = async (draft: Draft) => {
        setBusy(true); setFormError('')
        try {
            const created = await api.createMethodology(toPayload(draft)) as Methodology
            setItems(current => [...(current ?? []), created])
            setCreating(false)
        } catch (err) {
            setFormError(err instanceof Error ? err.message : '创建失败')
        } finally {
            setBusy(false)
        }
    }

    const update = (updated: Methodology) =>
        setItems(current => (current ?? []).map(entry => entry.id === updated.id ? updated : entry))
    const remove = (id: string) => setItems(current => (current ?? []).filter(entry => entry.id !== id))

    return <div className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <div className="text-[11px] tracking-widest text-muted-foreground">METHODOLOGY</div>
                <h1 className="font-serif text-xl">写作方法库</h1>
                <p className="mt-1 text-sm text-muted-foreground">管理创作方法包，启用后会在生成时注入写作上下文。</p>
            </div>
            <Button onClick={() => { setCreating(true); setFormError('') }} disabled={creating}>
                <Plus size={15}/>新建方法
            </Button>
        </div>
        {error && (
            <div className="mb-4 flex items-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm">
                <p role="alert" className="flex-1">{error}</p>
                <Button variant="outline" size="sm" onClick={() => { setError(''); setAttempt(value => value + 1) }}>重试</Button>
            </div>
        )}
        {creating && (
            <div className="mb-6 rounded-lg border border-line bg-panel p-4">
                <h3 className="mb-3 font-serif text-base">新建方法</h3>
                {formError && <p role="alert" className="mb-3 text-xs text-danger">{formError}</p>}
                <Form initial={EMPTY_DRAFT} submitLabel="创建方法" busy={busy} onSubmit={create} onCancel={() => setCreating(false)}/>
            </div>
        )}
        {!items && !error && <p role="status" className="text-sm text-muted-foreground">正在加载方法库…</p>}
        {items?.length === 0 && <p className="text-sm text-muted-foreground">暂无方法包，点击右上角「新建方法」开始。</p>}
        {!!items?.length && (
            <section className="space-y-3">
                {items.map(item => <Entry key={item.id} item={item} onChange={update} onDelete={remove}/>)}
            </section>
        )}
    </div>
}
