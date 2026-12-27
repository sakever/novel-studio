import {useMemo, useState} from 'react'
import {AlertTriangle, Pencil, Plus, Search, Trash2, Users, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import PageHeader from '@/components/composed/PageHeader'
import MarkdownContent from '@/components/ui/markdown-content'
import {cn} from '@/lib/utils'
import type {Character, Entity, HistoryEntry, Memory} from '@/lib/types'

type Props = {
    memory: Memory | null
    busy: string
    onEditCharacter: (character?: Character) => void
    onEditEntity: (entity?: Entity) => void
    onGenerate: () => void
    onDeleteCharacter: (id: string) => void
    onDeleteEntity: (id: string) => void
}

type CategoryKey = 'all' | 'character' | 'item' | 'location' | 'faction' | 'skill' | 'other'

type ArchiveRecord = {
    key: string
    kind: 'character' | 'entity'
    id: string
    name: string
    category: Exclude<CategoryKey, 'all'>
    typeLabel: string
    profile: string
    statusLabel: string
    statusTone: 'moss' | 'danger' | 'muted'
    current_state: Record<string, string>
    history: HistoryEntry[]
    raw: Character | Entity
}

const CATEGORY_LABEL: Record<CategoryKey, string> = {
    all: '全部档案',
    character: '人物',
    item: '物品',
    location: '地点',
    faction: '势力',
    skill: '技能',
    other: '其他',
}

const ENTITY_TYPE_LABEL: Record<string, string> = {
    item: '物品',
    location: '地点',
    faction: '势力',
    skill: '技能',
    other: '其他',
}

function characterStatus(status: string): { label: string; tone: ArchiveRecord['statusTone'] } {
    if (status === 'alive') return {label: '存活', tone: 'moss'}
    if (status === 'dead') return {label: '死亡', tone: 'danger'}
    return {label: status || '未知', tone: 'muted'}
}

function entityStatus(status: string): { label: string; tone: ArchiveRecord['statusTone'] } {
    if (status === 'active') return {label: '有效', tone: 'moss'}
    if (status === 'destroyed') return {label: '已毁', tone: 'danger'}
    if (status === 'inactive') return {label: '停用', tone: 'muted'}
    return {label: status || '未知', tone: 'muted'}
}

const toneClass: Record<ArchiveRecord['statusTone'], string> = {
    moss: 'text-moss',
    danger: 'text-danger',
    muted: 'text-foreground/80',
}

export default function CharactersView(p: Props) {
    const {characters = [], entities = []} = p.memory || {}
    const [category, setCategory] = useState<CategoryKey>('all')
    const [query, setQuery] = useState('')
    const [selectedKey, setSelectedKey] = useState('')

    const records = useMemo<ArchiveRecord[]>(() => {
        const characterRecords = characters.map((c): ArchiveRecord => {
            const status = characterStatus(c.status)
            return {
                key: `char:${c.id}`,
                kind: 'character',
                id: c.id,
                name: c.name,
                category: 'character',
                typeLabel: c.role || '人物',
                profile: c.profile || '',
                statusLabel: status.label,
                statusTone: status.tone,
                current_state: c.current_state || {},
                history: c.history || [],
                raw: c,
            }
        })
        const entityRecords = entities.map((e): ArchiveRecord => {
            const type: Exclude<CategoryKey, 'all'> = ENTITY_TYPE_LABEL[e.entity_type]
                ? e.entity_type as Exclude<CategoryKey, 'all'>
                : 'other'
            const status = entityStatus(e.status)
            return {
                key: `ent:${e.id}`,
                kind: 'entity',
                id: e.id,
                name: e.name,
                category: type,
                typeLabel: ENTITY_TYPE_LABEL[type],
                profile: e.profile || '',
                statusLabel: status.label,
                statusTone: status.tone,
                current_state: e.current_state || {},
                history: e.history || [],
                raw: e,
            }
        })
        return [...characterRecords, ...entityRecords]
    }, [characters, entities])

    const countOf = (key: CategoryKey) =>
        key === 'all' ? records.length : records.filter(record => record.category === key).length

    const categories = useMemo<CategoryKey[]>(() => {
        const base: CategoryKey[] = ['all', 'character', 'item', 'location', 'faction', 'skill']
        if (records.some(record => record.category === 'other')) base.push('other')
        return base
    }, [records])

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase()
        return records.filter(record => {
            if (category !== 'all' && record.category !== category) return false
            if (!q) return true
            const haystack = [
                record.name, record.typeLabel, record.profile, record.statusLabel,
                ...Object.entries(record.current_state).flat(),
            ].join(' ').toLowerCase()
            return haystack.includes(q)
        })
    }, [records, category, query])

    const selected = filtered.find(record => record.key === selectedKey) ?? filtered[0] ?? null

    const stateEntries = selected ? Object.entries(selected.current_state || {}) : []
    const stats = selected ? [
        {label: selected.kind === 'character' ? '角色定位' : '档案类型', value: selected.kind === 'character' ? (selected.raw as Character).role || '未分类' : selected.typeLabel},
        {label: '当前状态', value: selected.statusLabel, tone: selected.statusTone},
        ...stateEntries.slice(0, 1).map(([key, value]) => ({label: key, value: String(value)})),
    ].slice(0, 3) : []

    const history = selected
        ? [...(selected.history || [])].sort((a, b) => (b.chapter_number ?? 0) - (a.chapter_number ?? 0))
        : []

    const profile = selected?.profile.trim() || ''
    const profileHasHeadings = /^#{1,3}\s+/m.test(profile)

    const edit = (record: ArchiveRecord) => {
        if (record.kind === 'character') p.onEditCharacter(record.raw as Character)
        else p.onEditEntity(record.raw as Entity)
    }

    return <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-6 lg:px-7">
        <PageHeader eyebrow="STORY ENTITIES" title="人物与实体"
                    description="管理人物、物品、地点和势力的身份、状态与关系。状态变化由章节事件驱动。"/>

        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
            <div className="relative w-full max-w-[390px]">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                <input aria-label="搜索档案" value={query} onChange={e => setQuery(e.target.value)}
                       placeholder="搜索人物、物品、地点或势力…"
                       className="h-10 w-full rounded-sm border border-line bg-panel pl-9 pr-3 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"/>
            </div>
            <span className="type-caption text-muted-foreground">共 {records.length} 份档案</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={p.onGenerate}>
                    <WandSparkles size={14}/>AI 生成人物
                </Button>
                <Button variant="outline" size="sm" onClick={() => p.onEditEntity()}>
                    <Plus size={14}/>新增实体
                </Button>
                <Button size="sm" onClick={() => p.onEditCharacter()}>
                    <Plus size={14}/>新增人物
                </Button>
            </div>
        </div>

        <div className="grid items-stretch gap-3.5 xl:min-h-[650px] xl:grid-cols-[190px_280px_minmax(0,1fr)] 2xl:grid-cols-[220px_330px_minmax(0,1fr)]">
            <section className="wb-panel">
                <div className="border-b border-line px-4 py-3.5">
                    <strong className="type-body">档案分类</strong>
                </div>
                <div className="flex gap-1 overflow-x-auto p-2.5 xl:flex-col xl:overflow-visible">
                    {categories.map(key => {
                        const active = category === key
                        return <button key={key} type="button" onClick={() => setCategory(key)}
                                       aria-pressed={active}
                                       className={cn('flex shrink-0 items-center justify-between gap-3 rounded-sm px-2.5 py-2.5 text-left type-caption transition-colors',
                                           active ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground')}>
                            <span>{CATEGORY_LABEL[key]}</span>
                            <span className="type-caption opacity-70">{countOf(key)}</span>
                        </button>
                    })}
                </div>
            </section>

            <section className="wb-panel flex flex-col">
                <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
                    <strong className="type-body">{category === 'all' ? '全部档案' : `${CATEGORY_LABEL[category]}档案`}</strong>
                    <small className="type-caption text-muted-foreground">{filtered.length} 份</small>
                </div>
                <div className="max-h-[300px] flex-1 overflow-y-auto xl:max-h-[690px]">
                    {filtered.length === 0 && (
                        <div className="px-4 py-8 text-center type-caption text-muted-foreground">
                            {records.length === 0
                                ? '还没有档案。创建人物或实体，或在章节记忆提案审核后纳入。'
                                : '没有匹配的档案，换个关键词或分类试试。'}
                        </div>
                    )}
                    {filtered.map(record => {
                        const active = selected?.key === record.key
                        return <button key={record.key} type="button" onClick={() => setSelectedKey(record.key)}
                                       className={cn('block w-full border-b border-line/60 px-3.5 py-3 text-left transition-colors',
                                           active ? 'bg-primary/10' : 'hover:bg-primary/[0.06]')}>
                            <b className="block truncate type-caption font-semibold">{record.name}</b>
                            <small className="mt-1 block truncate type-caption text-muted-foreground">
                                {record.typeLabel} · {record.statusLabel}
                            </small>
                        </button>
                    })}
                </div>
            </section>

            <section className="wb-panel flex flex-col">
                {!selected ? (
                    <Empty className="border-0">
                        <EmptyHeader>
                            <EmptyMedia variant="icon"><Users size={20}/></EmptyMedia>
                            <EmptyTitle className="type-heading">{records.length === 0 ? '还没有档案' : '没有可展示的档案'}</EmptyTitle>
                            <EmptyDescription>
                                {records.length === 0
                                    ? '创建人物或实体，或在章节记忆提案审核后纳入。'
                                    : '选择左侧列表中的一份档案，或调整分类与搜索词。'}
                            </EmptyDescription>
                        </EmptyHeader>
                        {records.length === 0 &&
                            <EmptyContent>
                                <Button size="sm" onClick={() => p.onEditCharacter()}><Plus size={14}/>新增人物</Button>
                            </EmptyContent>}
                    </Empty>
                ) : (
                    <div className="p-5 sm:p-6">
                        <div className="flex flex-wrap items-center gap-3.5 border-b border-line pb-5">
                            <div className="wb-seal size-14 type-title">
                                {selected.name.slice(0, 1)}
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="m-0 mb-1.5 font-serif type-title">{selected.name}</h2>
                                <p className="type-caption text-muted-foreground">
                                    {selected.kind === 'character' ? (selected.raw as Character).role || '未分类角色' : selected.typeLabel}
                                    {' · '}
                                    {selected.statusLabel}
                                </p>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => edit(selected)}>
                                <Pencil size={14}/>编辑档案
                            </Button>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="outline" size="sm" className="text-danger hover:text-danger"
                                            disabled={!!p.busy}>
                                        <Trash2 size={14}/>删除档案
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle className="flex items-center gap-2">
                                            <AlertTriangle size={16} className="text-danger"/>
                                            删除{selected.kind === 'character' ? '人物' : '实体'}「{selected.name}」？
                                        </AlertDialogTitle>
                                        <AlertDialogDescription>
                                            将永久删除该档案及其状态变化记录，已确认的故事事件与人物认知会保留。此操作无法恢复。
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>取消</AlertDialogCancel>
                                        <AlertDialogAction variant="destructive"
                                                           onClick={() => selected.kind === 'character'
                                                               ? p.onDeleteCharacter(selected.id)
                                                               : p.onDeleteEntity(selected.id)}>
                                            删除
                                        </AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>

                        <div className="my-4 grid grid-cols-3 gap-2.5">
                            {stats.map((stat, i) => (
                                <div key={i} className="rounded-sm border border-line bg-panel-raised px-3 py-3">
                                    <small className="block type-caption text-muted-foreground">{stat.label}</small>
                                    <b className={cn('mt-1.5 block truncate type-body', stat.tone ? toneClass[stat.tone] : '')}>{stat.value}</b>
                                </div>
                            ))}
                        </div>

                        {profileHasHeadings ? (
                            <MarkdownContent content={profile}/>
                        ) : (
                            <section className="doc-section">
                                <h3>{selected.kind === 'character' ? '人物简介' : '档案描述'}</h3>
                                <p>{profile || '尚未补充档案描述。'}</p>
                            </section>
                        )}

                        <section className="doc-section">
                            <h3>当前状态</h3>
                            {stateEntries.length === 0 ? (
                                <p className="text-muted-foreground">尚未记录状态项，可通过编辑档案或批准记忆提案补充。</p>
                            ) : (
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {stateEntries.map(([key, value]) => (
                                        <div key={key} className="rounded-sm border border-line bg-panel-raised px-3 py-2.5">
                                            <small className="block type-caption text-muted-foreground">{key}</small>
                                            <span className="mt-1 block type-caption text-foreground/90">{String(value)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        <section className="doc-section">
                            <h3>状态变化时间线</h3>
                            {history.length === 0 ? (
                                <p className="text-muted-foreground">暂无状态变化记录。</p>
                            ) : (
                                <div className="wb-timeline">
                                    {history.map((entry, i) => (
                                        <div key={i} className="wb-timeline-item">
                                            <b className="type-caption">{entry.chapter_number != null ? `第 ${entry.chapter_number} 章` : '人工修订'} · {entry.field}</b>
                                            <small className="mt-1 block type-caption text-muted-foreground">
                                                {entry.before_value || '未记录'} → {entry.after_value || '未说明'}
                                            </small>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </section>
        </div>
    </div>
}
