import {useMemo, useState} from 'react'
import {BookOpen, Hash, Pencil, Plus, Search, Trash2, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import PageHeader from '@/components/composed/PageHeader'
import MarkdownContent from '@/components/ui/markdown-content'
import {api} from '@/lib/api'
import {flash} from '@/lib/toast'
import {cn} from '@/lib/utils'
import {orderWorldSettings, WORLD_SETTING_CATEGORIES, worldCategoryMeta} from '@/lib/world-settings'
import type {Project, WorldSetting, WorldSettingCategory} from '@/lib/types'
import WorldSettingModal, {EMPTY_WORLD_SETTING_FORM, type WorldSettingForm} from '@/components/modals/WorldSettingModal'
import ProjectInfoModal, {type ProjectInfoForm} from '@/components/modals/ProjectInfoModal'

type Props = {
    project: Project
    worldSettings: WorldSetting[]
    busy: string
    onGenerate: () => void
    onReload: () => Promise<void>
}

type CategoryKey = 'all' | WorldSettingCategory

const CATEGORY_FILTERS: Array<{key: CategoryKey; label: string}> = [
    {key: 'all', label: '全部设定'},
    ...WORLD_SETTING_CATEGORIES.map(category => ({key: category.key as CategoryKey, label: category.title})),
]

function excerpt(text: string, max = 40): string {
    const flat = text.replace(/\s+/g, ' ').trim()
    return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

export default function WorldView(p: Props) {
    const [category, setCategory] = useState<CategoryKey>('all')
    const [query, setQuery] = useState('')
    const [selectedId, setSelectedId] = useState('')
    const [modal, setModal] = useState<{mode: 'create' | 'edit'; form: WorldSettingForm} | null>(null)
    const [infoOpen, setInfoOpen] = useState(false)
    const [infoForm, setInfoForm] = useState<ProjectInfoForm>({
        title: p.project.title || '', genre: p.project.genre || '', platform: p.project.platform || '',
        target_words: Number(p.project.target_words || 0),
    })
    const [actionBusy, setActionBusy] = useState('')

    const countOf = (key: CategoryKey) =>
        key === 'all' ? p.worldSettings.length : p.worldSettings.filter(row => row.category === key).length

    const queryNorm = query.trim().toLowerCase()
    const visible = useMemo(() => {
        const base = p.worldSettings.filter(row => {
            if (category !== 'all' && row.category !== category) return false
            if (!queryNorm) return true
            const haystack = [row.title, row.content, worldCategoryMeta(row.category).title].join(' ').toLowerCase()
            return haystack.includes(queryNorm)
        })
        const out: Array<{setting: WorldSetting; depth: number}> = []
        for (const meta of WORLD_SETTING_CATEGORIES) {
            const rows = base.filter(row => row.category === meta.key)
            if (!rows.length) continue
            for (const row of orderWorldSettings(rows)) out.push({setting: row, depth: row.depth})
        }
        return out
    }, [p.worldSettings, category, queryNorm])

    const selected = visible.find(item => item.setting.id === selectedId)?.setting ?? visible[0]?.setting ?? null
    const directChildren = selected ? p.worldSettings.filter(row => row.parent_id === selected.id) : []
    const ancestorTitles = useMemo(() => {
        const titles: string[] = []
        if (!selected) return titles
        const byId = new Map(p.worldSettings.map(row => [row.id, row]))
        let current = selected.parent_id
        const seen = new Set<string>()
        while (current && !seen.has(current)) {
            seen.add(current)
            const parent = byId.get(current)
            if (!parent) break
            titles.unshift(parent.title || '未命名设定')
            current = parent.parent_id
        }
        return titles
    }, [selected, p.worldSettings])

    const openCreate = (parent?: WorldSetting) => {
        const fallbackCategory: WorldSettingCategory = category !== 'all' ? category : (parent?.category || 'rules')
        setModal({
            mode: 'create',
            form: {
                ...EMPTY_WORLD_SETTING_FORM,
                category: parent?.category || fallbackCategory,
                parent_id: parent?.id || '',
            },
        })
    }

    const openEdit = (setting: WorldSetting) => {
        setModal({
            mode: 'edit',
            form: {
                id: setting.id,
                category: setting.category,
                parent_id: setting.parent_id || '',
                title: setting.title,
                content: setting.content,
            },
        })
    }

    const saveSetting = async () => {
        if (!modal) return
        if (!modal.form.title.trim()) {
            flash('请填写设定名称', 'error')
            return
        }
        setActionBusy('save')
        try {
            const saved = await api.saveWorldSetting(p.project.id, modal.form.id || undefined, {
                category: modal.form.category,
                parent_id: modal.form.parent_id || null,
                title: modal.form.title.trim(),
                content: modal.form.content,
            }) as WorldSetting
            await p.onReload()
            if (saved?.id) setSelectedId(saved.id)
            if (saved?.category && category !== 'all' && category !== saved.category) setCategory(saved.category)
            setModal(null)
            flash(modal.mode === 'edit' ? '设定条目已更新' : '设定条目已创建')
        } catch (e) {
            flash(e instanceof Error ? e.message : '保存设定失败', 'error')
        } finally {
            setActionBusy('')
        }
    }

    const deleteSetting = async (setting: WorldSetting) => {
        const childCount = p.worldSettings.filter(row => row.parent_id === setting.id).length
        const childNote = childCount ? '及其所有下级节点' : ''
        if (!window.confirm(`删除设定「${setting.title}」${childNote}？`)) return
        setActionBusy('delete')
        try {
            await api.deleteWorldSetting(p.project.id, setting.id)
            await p.onReload()
            setSelectedId(setting.parent_id || '')
            flash('设定条目已删除')
        } catch (e) {
            flash(e instanceof Error ? e.message : '删除设定失败', 'error')
        } finally {
            setActionBusy('')
        }
    }

    const openProjectInfo = () => {
        setInfoForm({
            title: p.project.title || '', genre: p.project.genre || '', platform: p.project.platform || '',
            target_words: Number(p.project.target_words || 0),
        })
        setInfoOpen(true)
    }

    const saveProjectInfo = async () => {
        if (!infoForm.title.trim()) {
            flash('请填写作品名称', 'error')
            return
        }
        setActionBusy('project-info')
        try {
            await api.updateProject(p.project.id, {...infoForm, title: infoForm.title.trim()})
            await p.onReload()
            setInfoOpen(false)
            flash('作品信息已保存')
        } catch (e) {
            flash(e instanceof Error ? e.message : '保存作品信息失败', 'error')
        } finally {
            setActionBusy('')
        }
    }

    const categoryLabel = category === 'all' ? '全部设定' : worldCategoryMeta(category).title

    return <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-6 lg:px-7">
        <PageHeader eyebrow="WORLDBUILDING" title="世界观设定"
                    description="按分类维护故事基础、世界运行规则、全书大纲与文风档案；每条设定都可以继续添加下级节点，并自动进入提示词拼接的素材树。"
                    note={<div className="wb-scope-note">✦ 只把已确认的设定写入这里；AI 建议先作为草稿审核</div>}
                    action={<Button variant="outline" onClick={p.onGenerate} disabled={!!p.busy}>
                        <WandSparkles size={15}/>AI 生成设定
                    </Button>}/>

        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
            <div className="relative w-full max-w-[390px]">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                <input aria-label="搜索设定" value={query} onChange={e => setQuery(e.target.value)}
                       placeholder="搜索设定名称或内容…"
                       className="h-10 w-full rounded-sm border border-line bg-panel pl-9 pr-3 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"/>
            </div>
            <span className="type-caption text-muted-foreground">共 {p.worldSettings.length} 条设定</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={openProjectInfo} disabled={!!actionBusy}>
                    <BookOpen size={14}/>作品信息
                </Button>
                <Button size="sm" onClick={() => openCreate()} disabled={!!actionBusy}>
                    <Plus size={14}/>新增设定
                </Button>
            </div>
        </div>

        <div className="grid items-stretch gap-3.5 xl:min-h-[650px] xl:grid-cols-[190px_300px_minmax(0,1fr)] 2xl:grid-cols-[220px_340px_minmax(0,1fr)]">
            <section className="wb-panel">
                <div className="border-b border-line px-4 py-3.5">
                    <strong className="type-body">设定分类</strong>
                </div>
                <div className="flex gap-1 overflow-x-auto p-2.5 xl:flex-col xl:overflow-visible">
                    {CATEGORY_FILTERS.map(item => {
                        const active = category === item.key
                        return <button key={item.key} type="button" onClick={() => setCategory(item.key)}
                                       aria-pressed={active}
                                       className={cn('flex shrink-0 items-center justify-between gap-3 rounded-sm px-2.5 py-2.5 text-left type-caption transition-colors',
                                           active ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground')}>
                            <span>{item.label}</span>
                            <span className="type-caption opacity-70">{countOf(item.key)}</span>
                        </button>
                    })}
                </div>
            </section>

            <section className="wb-panel flex flex-col">
                <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
                    <strong className="type-body">{categoryLabel}</strong>
                    <small className="type-caption text-muted-foreground">{visible.length} 条</small>
                </div>
                <div className="max-h-[300px] flex-1 overflow-y-auto xl:max-h-[690px]">
                    {visible.length === 0 && (
                        <div className="space-y-2 px-4 py-8 text-center type-caption text-muted-foreground">
                            <p>{query.trim()
                                ? '没有匹配的设定，换个关键词或分类试试。'
                                : '这个分类还没有设定条目。'}</p>
                            {!query.trim() && <Button variant="outline" size="xs" onClick={() => openCreate()}>
                                <Plus size={12}/>新增设定
                            </Button>}
                        </div>
                    )}
                    {visible.map(({setting, depth}) => {
                        const active = selected?.id === setting.id
                        const meta = worldCategoryMeta(setting.category)
                        const children = p.worldSettings.filter(row => row.parent_id === setting.id)
                        return <button key={setting.id} type="button" onClick={() => setSelectedId(setting.id)}
                                       style={{paddingLeft: `${12 + depth * 14}px`}}
                                       className={cn('block w-full border-b border-line/60 py-3 pr-3.5 text-left transition-colors',
                                           active ? 'bg-primary/10' : 'hover:bg-primary/[0.06]')}>
                            <span className="flex items-center gap-1.5">
                                {depth > 0 && <Hash size={11} className="shrink-0 text-muted-foreground"/>}
                                <b className="min-w-0 flex-1 truncate type-caption font-semibold">{setting.title || '未命名设定'}</b>
                                {children.length > 0 && <span className="shrink-0 type-caption text-muted-foreground">{children.length} 子项</span>}
                            </span>
                            <small className="mt-1 block truncate type-caption text-muted-foreground">
                                {category === 'all' ? `${meta.title} · ` : ''}
                                {excerpt(setting.content) || '尚未填写内容'}
                            </small>
                        </button>
                    })}
                </div>
            </section>

            <section className="wb-panel flex flex-col">
                {!selected ? (
                    <Empty className="border-0">
                        <EmptyHeader>
                            <EmptyMedia variant="icon"><BookOpen size={20}/></EmptyMedia>
                            <EmptyTitle className="type-heading">{p.worldSettings.length === 0 ? '还没有世界设定' : '没有可展示的设定'}</EmptyTitle>
                            <EmptyDescription>
                                {p.worldSettings.length === 0
                                    ? '新增设定条目，或让 AI 先生成一份可审核的设定初稿。'
                                    : '选择中间列表中的一条设定，或调整分类与搜索词。'}
                            </EmptyDescription>
                        </EmptyHeader>
                        {p.worldSettings.length === 0 &&
                            <EmptyContent>
                                <Button size="sm" onClick={() => openCreate()}><Plus size={14}/>新增设定</Button>
                            </EmptyContent>}
                    </Empty>
                ) : (
                    <div className="p-5 sm:p-6">
                        <div className="flex flex-wrap items-center gap-3.5 border-b border-line pb-5">
                            <div className="wb-seal size-14 type-title">
                                {(selected.title || '设').slice(0, 1)}
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="m-0 mb-1.5 font-serif type-title">{selected.title || '未命名设定'}</h2>
                                <p className="type-caption text-muted-foreground">
                                    {worldCategoryMeta(selected.category).title}
                                    {ancestorTitles.length > 0 ? ` · ${ancestorTitles.join(' / ')}` : ''}
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button variant="outline" size="sm" onClick={() => openCreate(selected)} disabled={!!actionBusy}>
                                    <Plus size={14}/>新增子节点
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => openEdit(selected)} disabled={!!actionBusy}>
                                    <Pencil size={14}/>编辑设定
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => void deleteSetting(selected)} disabled={!!actionBusy}
                                        className="text-danger hover:border-danger/40 hover:text-danger">
                                    <Trash2 size={14}/>删除
                                </Button>
                            </div>
                        </div>

                        <section className="doc-section">
                            <h3>设定内容</h3>
                            {selected.content.trim() ? (
                                <MarkdownContent content={selected.content}/>
                            ) : (
                                <p className="text-muted-foreground">尚未填写设定内容。</p>
                            )}
                        </section>

                        {directChildren.length > 0 && (
                            <section className="doc-section">
                                <h3>下级节点（{directChildren.length}）</h3>
                                <div className="flex flex-wrap gap-2">
                                    {directChildren.map(child => (
                                        <button key={child.id} type="button" onClick={() => setSelectedId(child.id)}
                                                className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-panel-raised px-2.5 py-1.5 type-caption transition-colors hover:border-primary/40 hover:text-primary">
                                            <Hash size={11}/>{child.title || '未命名设定'}
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>
                )}
            </section>
        </div>

        <WorldSettingModal open={!!modal}
                           mode={modal?.mode || 'create'}
                           form={modal?.form || EMPTY_WORLD_SETTING_FORM}
                           settings={p.worldSettings}
                           busy={actionBusy === 'save' ? 'save' : ''}
                           onForm={patch => setModal(current => current ? {...current, form: {...current.form, ...patch}} : current)}
                           onCancel={() => { if (!actionBusy) setModal(null) }}
                           onSubmit={() => { void saveSetting() }}/>
        <ProjectInfoModal open={infoOpen}
                          form={infoForm}
                          busy={actionBusy === 'project-info' ? 'project-info' : ''}
                          onForm={patch => setInfoForm(current => ({...current, ...patch}))}
                          onCancel={() => { if (!actionBusy) setInfoOpen(false) }}
                          onSubmit={() => { void saveProjectInfo() }}/>
    </div>
}
