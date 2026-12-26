import {useEffect, useMemo, useState} from 'react'
import type {FormEvent} from 'react'
import {AlertCircle, Library, LoaderCircle, Pencil, Plus, Search, Trash2} from 'lucide-react'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {Button} from '@/components/ui/button'
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import PageHeader from '@/components/composed/PageHeader'
import MarkdownContent from '@/components/ui/markdown-content'
import {api} from '@/lib/api'
import {cn} from '@/lib/utils'
import type {Methodology} from '@/lib/types'

const fieldClass = 'w-full rounded-md border border-input bg-panel px-3 py-2.5 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const fieldLabel = 'type-caption text-foreground/80'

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
    category: draft.category.trim() || '自定义方法',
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
    return <form onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(draft) }}>
        <fieldset disabled={busy} className="grid gap-3.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
                <span className={fieldLabel}>方法名称</span>
                <input required maxLength={120} value={draft.title} className={fieldClass}
                       onChange={e => setDraft({...draft, title: e.target.value})}/>
            </label>
            <label className="flex flex-col gap-1.5">
                <span className={fieldLabel}>分类</span>
                <input maxLength={60} value={draft.category} className={fieldClass}
                       onChange={e => setDraft({...draft, category: e.target.value})}/>
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={fieldLabel}>一句话说明</span>
                <input maxLength={200} value={draft.summary} className={fieldClass}
                       onChange={e => setDraft({...draft, summary: e.target.value})}/>
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={fieldLabel}>适用题材（顿号或逗号分隔，留空表示全部题材）</span>
                <input value={draft.genres} className={fieldClass} placeholder="例如 修仙、玄幻"
                       onChange={e => setDraft({...draft, genres: e.target.value})}/>
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className={fieldLabel}>创作指导（Markdown，可用 ## 分节）</span>
                <textarea rows={12} maxLength={12000} required value={draft.content}
                          className={`${fieldClass} min-h-64 resize-y font-mono`}
                          placeholder={'## 设计目标\n\n说明这个方法要解决的问题。\n\n## 使用方式\n\n给出可执行的步骤与检查标准。'}
                          onChange={e => setDraft({...draft, content: e.target.value})}/>
            </label>
            <label className="flex flex-col gap-1.5">
                <span className={fieldLabel}>来源说明（可选）</span>
                <input maxLength={200} value={draft.source_note} className={fieldClass}
                       onChange={e => setDraft({...draft, source_note: e.target.value})}/>
            </label>
            <label className="flex items-center gap-2 self-end pb-2 type-body">
                <input type="checkbox" checked={draft.enabled} className="size-4 accent-[var(--primary)]"
                       onChange={e => setDraft({...draft, enabled: e.target.checked})}/>
                <span>启用（生成时注入上下文）</span>
            </label>
            <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-line bg-panel px-0.5 pb-0.5 pt-3.5 sm:col-span-2">
                <Button type="button" variant="outline" size="sm" onClick={onCancel}>取消</Button>
                <Button type="submit" size="sm" disabled={busy || !draft.title.trim() || !draft.content.trim()}>
                    {busy && <LoaderCircle className="animate-spin" size={14}/>}
                    {busy ? '正在保存…' : submitLabel}
                </Button>
            </div>
        </fieldset>
    </form>
}

export default function MethodologyLibrary() {
    const [items, setItems] = useState<Methodology[] | null>(null)
    const [error, setError] = useState('')
    const [attempt, setAttempt] = useState(0)
    const [query, setQuery] = useState('')
    const [selectedId, setSelectedId] = useState('')
    const [editingId, setEditingId] = useState<string | null>(null)
    const [busyId, setBusyId] = useState('')
    const [actionError, setActionError] = useState('')
    const [notice, setNotice] = useState('')
    const [confirmDelete, setConfirmDelete] = useState(false)
    const [creating, setCreating] = useState(false)
    const [createBusy, setCreateBusy] = useState(false)
    const [createError, setCreateError] = useState('')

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

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        const list = items ?? []
        if (!q) return list
        return list.filter(item =>
            [item.title, item.summary, item.category, item.source_note, item.genres.join(' '), item.content]
                .join(' ')
                .toLowerCase()
                .includes(q))
    }, [items, query])

    const selected = filtered.find(item => item.id === selectedId) ?? filtered[0] ?? null
    const editing = !!selected && editingId === selected.id
    const busy = !!selected && busyId === selected.id

    useEffect(() => {
        setEditingId(null)
        setActionError('')
        setNotice('')
        setConfirmDelete(false)
    }, [selected?.id])

    const select = (id: string) => {
        setSelectedId(id)
        setEditingId(null)
        setActionError('')
        setNotice('')
    }

    const toggle = async (item: Methodology) => {
        if (busyId) return
        setBusyId(item.id); setActionError(''); setNotice('')
        try {
            const updated = await api.patchMethodology(item.id, {enabled: !item.enabled}) as Methodology
            setItems(current => (current ?? []).map(entry => entry.id === updated.id ? updated : entry))
            setNotice(updated.enabled ? '已启用该方法：符合题材时将注入上下文' : '已停用该方法')
        } catch (err) {
            setActionError(err instanceof Error ? err.message : '操作失败')
        } finally {
            setBusyId('')
        }
    }

    const save = async (item: Methodology, draft: Draft) => {
        if (busyId) return
        setBusyId(item.id); setActionError(''); setNotice('')
        try {
            const updated = await api.patchMethodology(item.id, toPayload(draft)) as Methodology
            setItems(current => (current ?? []).map(entry => entry.id === updated.id ? updated : entry))
            setEditingId(null)
            setNotice('方法已保存')
        } catch (err) {
            setActionError(err instanceof Error ? err.message : '保存失败')
        } finally {
            setBusyId('')
        }
    }

    const remove = async (item: Methodology) => {
        if (busyId) return
        setBusyId(item.id); setActionError(''); setNotice('')
        try {
            await api.deleteMethodology(item.id)
            setItems(current => (current ?? []).filter(entry => entry.id !== item.id))
            setSelectedId('')
            setConfirmDelete(false)
        } catch (err) {
            setActionError(err instanceof Error ? err.message : '删除失败')
            setBusyId('')
            setConfirmDelete(false)
        }
    }

    const create = async (draft: Draft) => {
        if (createBusy) return
        setCreateBusy(true); setCreateError('')
        try {
            const created = await api.createMethodology(toPayload(draft)) as Methodology
            setItems(current => [...(current ?? []), created])
            setCreating(false)
            setQuery('')
            select(created.id)
        } catch (err) {
            setCreateError(err instanceof Error ? err.message : '创建失败')
        } finally {
            setCreateBusy(false)
        }
    }

    return <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-6 lg:px-7">
        <PageHeader eyebrow="METHODOLOGY" title="写作方法库"
                    description="管理可复用的创作方法。启用后，会在相关创作任务中按需注入上下文。"
                    note={<div className="wb-scope-note">✦ 当前项目专属 · 也可创建跨题材通用方法</div>}
                    action={<Button onClick={() => { setCreating(true); setCreateError('') }} disabled={creating}>
                        <Plus size={15}/>新建方法
                    </Button>}/>

        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
            <div className="relative w-full max-w-[390px]">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                <input aria-label="搜索方法" value={query} onChange={e => setQuery(e.target.value)}
                       placeholder="搜索方法名称、说明或正文…"
                       className="h-10 w-full rounded-sm border border-line bg-panel pl-9 pr-3 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"/>
            </div>
            <span className="type-caption text-muted-foreground">
                {items ? `共 ${filtered.length} 项方法` : '正在加载…'}
            </span>
        </div>

        {error && (
            <div className="mb-4 flex items-center gap-3 rounded-sm border border-danger/30 bg-danger/10 px-4 py-3 type-body">
                <AlertCircle size={16} className="shrink-0 text-danger"/>
                <p role="alert" className="flex-1">{error}</p>
                <Button variant="outline" size="sm" onClick={() => { setError(''); setAttempt(value => value + 1) }}>重试</Button>
            </div>
        )}

        {!items && !error && <p role="status" className="type-body text-muted-foreground">正在加载方法库…</p>}

        {items && (
            <div className="grid items-stretch gap-4 xl:min-h-[650px] xl:grid-cols-[minmax(300px,390px)_minmax(0,1fr)]">
                <section className="wb-panel flex flex-col">
                    <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
                        <strong className="type-body">创作方法 <small className="ml-1 type-caption text-muted-foreground">· {filtered.length} 项</small></strong>
                        <small className="type-caption text-muted-foreground">选择一项查看详情</small>
                    </div>
                    <div className="flex max-h-[330px] flex-1 flex-col gap-1 overflow-y-auto p-1.5 xl:max-h-[690px]">
                        {filtered.length === 0 && (
                            <Empty className="border-0 py-8 md:py-8">
                                <EmptyHeader>
                                    <EmptyTitle className="type-heading">{items.length === 0 ? '暂无方法包' : '没有匹配的方法'}</EmptyTitle>
                                    <EmptyDescription>
                                        {items.length === 0 ? '点击右上角「新建方法」开始创建。' : '换个关键词试试。'}
                                    </EmptyDescription>
                                </EmptyHeader>
                            </Empty>
                        )}
                        {filtered.map(item => {
                            const active = selected?.id === item.id
                            return <button key={item.id} type="button" onClick={() => select(item.id)}
                                           className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-sm border px-3 py-3 text-left transition-colors',
                                               active
                                                   ? 'border-primary/25 bg-primary/10'
                                                   : 'border-transparent hover:bg-primary/[0.05]')}>
                                <span className="min-w-0">
                                    <b className="block type-body font-semibold">{item.title}</b>
                                    <p className="mt-1 line-clamp-2 type-caption text-muted-foreground">{item.summary || '尚未填写说明'}</p>
                                    <span className="mt-2 flex items-center gap-2">
                                        <span className="rounded-full border border-primary/20 bg-primary/[0.08] px-2 py-0.5 type-caption text-primary">{item.category}</span>
                                        <span className={cn('inline-flex items-center gap-1.5 type-caption',
                                            item.enabled ? 'text-moss' : 'text-muted-foreground')}>
                                            <i className={cn('size-1.5 rounded-full', item.enabled ? 'bg-moss' : 'bg-muted-foreground/60')}/>
                                            {item.enabled ? '已启用' : '已停用'}
                                        </span>
                                    </span>
                                </span>
                                <span className="pt-0.5 text-muted-foreground">›</span>
                            </button>
                        })}
                    </div>
                </section>

                <section className="wb-panel flex flex-col">
                    {!selected ? (
                        <Empty className="border-0">
                            <EmptyHeader>
                                <EmptyMedia variant="icon"><Library size={20}/></EmptyMedia>
                                <EmptyTitle className="type-heading">{items.length === 0 ? '暂无方法' : '没有可展示的方法'}</EmptyTitle>
                                <EmptyDescription>
                                    {items.length === 0 ? '创建第一条写作方法后，在这里查看详情。' : '调整搜索词或新建一条方法。'}
                                </EmptyDescription>
                            </EmptyHeader>
                            {items.length === 0 &&
                                <EmptyContent>
                                    <Button size="sm" onClick={() => { setCreating(true); setCreateError('') }}><Plus size={14}/>新建方法</Button>
                                </EmptyContent>}
                        </Empty>
                    ) : <>
                        <div className="border-b border-line px-5 pb-4 pt-5 sm:px-6">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="min-w-0 flex-[1_1_260px]">
                                    <h2 className="m-0 mb-1.5 font-serif type-title">{selected.title}</h2>
                                    <p className="max-w-[680px] type-caption text-muted-foreground">
                                        {selected.summary || '尚未填写说明。'}
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <span className="rounded-sm border border-line bg-panel-raised px-2.5 py-1.5 type-caption text-foreground/80">
                                            <strong className="mr-1 font-semibold">分类</strong>{selected.category || '未分类'}
                                        </span>
                                        <span className="rounded-sm border border-line bg-panel-raised px-2.5 py-1.5 type-caption text-foreground/80">
                                            <strong className="mr-1 font-semibold">适用题材</strong>{selected.genres.length ? selected.genres.join('、') : '全部题材'}
                                        </span>
                                        <span className="rounded-sm border border-line bg-panel-raised px-2.5 py-1.5 type-caption text-foreground/80">
                                            <strong className="mr-1 font-semibold">上下文</strong>{selected.enabled ? '生成时注入' : '未注入'}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    <span className={cn('inline-flex items-center gap-1.5 type-caption',
                                        selected.enabled ? 'text-moss' : 'text-muted-foreground')}>
                                        <i className={cn('size-1.5 rounded-full', selected.enabled ? 'bg-moss' : 'bg-muted-foreground/60')}/>
                                        {selected.enabled ? '已启用' : '已停用'}
                                    </span>
                                    <Button variant="outline" size="sm" disabled={busy} onClick={() => toggle(selected)}>
                                        {selected.enabled ? '停用' : '启用'}
                                    </Button>
                                    <Button variant="outline" size="sm" disabled={busy || editing}
                                            onClick={() => { setEditingId(selected.id); setActionError(''); setNotice('') }}>
                                        <Pencil size={14}/>{editing ? '编辑中' : '编辑'}
                                    </Button>
                                    <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-danger"
                                            title="删除方法" aria-label="删除方法" disabled={busy}
                                            onClick={() => setConfirmDelete(true)}>
                                        <Trash2 size={15}/>
                                    </Button>
                                </div>
                            </div>
                            {actionError && <p role="alert" className="mt-3 type-caption text-danger">{actionError}</p>}
                            {notice && <p role="status" className="mt-3 type-caption text-moss">{notice}</p>}
                        </div>

                        {editing ? (
                            <div className="flex-1 p-5 sm:p-6">
                                <Form key={selected.id} initial={toDraft(selected)} submitLabel="保存方法" busy={busy}
                                      onSubmit={draft => save(selected, draft)}
                                      onCancel={() => { setEditingId(null); setActionError(''); setNotice('') }}/>
                            </div>
                        ) : (
                            <div className="max-w-[960px] flex-1 px-5 pb-7 pt-5 sm:px-6">
                                {selected.content.trim()
                                    ? <MarkdownContent content={selected.content} skipFirstH1={selected.title}/>
                                    : <p className="mb-5 type-body text-muted-foreground">这条方法还没有填写创作指导。</p>}
                                <div className="wb-callout">
                                    使用原则：方法论是写作辅助，不是僵化公式。根据当前题材、剧情阶段和作者意图选择性应用。
                                </div>
                            </div>
                        )}

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 type-caption text-muted-foreground">
                            <span>
                                {selected.is_builtin ? '内置方法' : '项目内方法'}
                                {selected.source_note ? ` · ${selected.source_note}` : ''}
                            </span>
                            <span>{selected.enabled ? '已启用：符合题材时注入上下文' : '已停用：不会注入上下文'}</span>
                        </div>
                    </>}
                </section>
            </div>
        )}

        <Dialog open={creating} onOpenChange={open => { if (!open && !createBusy) setCreating(false) }}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <span className="wb-eyebrow">NEW METHOD</span>
                    <DialogTitle className="font-serif">新建方法</DialogTitle>
                </DialogHeader>
                <p className="type-caption text-muted-foreground">
                    方法会作为可复用指导，在启用且符合适用题材时进入创作上下文。
                </p>
                {createError && <p role="alert" className="type-caption text-danger">{createError}</p>}
                <div className="max-h-[65vh] overflow-y-auto pr-1">
                    <Form initial={EMPTY_DRAFT} submitLabel="创建方法" busy={createBusy}
                          onSubmit={create} onCancel={() => setCreating(false)}/>
                </div>
            </DialogContent>
        </Dialog>

        {selected && (
            <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>删除方法「{selected.title}」？</AlertDialogTitle>
                        <AlertDialogDescription>删除后无法恢复，生成时也不再注入该方法的指导。</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" disabled={busy} onClick={() => remove(selected)}>删除</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        )}
    </div>
}
