import {useMemo, useState} from 'react'
import {Check, Pencil, Trash2, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty'
import PageHeader from '@/components/composed/PageHeader'
import {cn, formatDateTime} from '@/lib/utils'
import type {Memory} from '@/lib/types'

const fieldClass = 'w-full rounded-md border border-input bg-panel px-2.5 py-2 type-body outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const cardClass = 'rounded-md border border-line bg-panel-raised/50 px-4 py-3 type-body'
const chipClass = 'inline-block rounded-full border border-primary/20 bg-primary/[0.08] px-2 py-0.5 type-caption text-primary'

const EVENT_TYPE_LABEL: Record<string, string> = {
    story_event: '故事事件',
    discovery: '发现线索',
    conflict: '冲突',
    battle: '战斗',
    character_death: '人物死亡',
    death: '人物死亡',
    item_gain: '获得物品',
    location_change: '位置变化',
    relationship_change: '关系变化',
    revelation: '信息揭示',
}

const FORESHADOW_STATUS_LABEL: Record<string, string> = {
    open: '未回收',
    revealed: '已揭示',
    paid_off: '已回收',
    resolved: '已回收',
    abandoned: '已废弃',
}

const EmptyState = ({text}: { text: string }) =>
    <Empty className="border-0 py-10 md:py-10">
        <EmptyHeader>
            <EmptyTitle className="type-heading">暂无记录</EmptyTitle>
            <EmptyDescription>{text}</EmptyDescription>
        </EmptyHeader>
    </Empty>

function CardActions({onEdit, onDelete, editing}: { onEdit: () => void; onDelete: () => void; editing: boolean }) {
    const [confirming, setConfirming] = useState(false)
    if (editing) return null
    if (confirming) return <span className="flex items-center gap-1 type-caption">
        <span className="text-muted-foreground">确认删除？</span>
        <Button variant="destructive" size="xs" onClick={onDelete}>删除</Button>
        <Button variant="ghost" size="xs" onClick={() => setConfirming(false)}>取消</Button>
    </span>
    return <span className="flex shrink-0 items-center gap-0.5">
        <Button variant="ghost" size="icon-xs" title="编辑" aria-label="编辑" className="text-muted-foreground" onClick={onEdit}>
            <Pencil size={14}/>
        </Button>
        <Button variant="ghost" size="icon-xs" title="删除" aria-label="删除" className="text-muted-foreground hover:text-danger"
                onClick={() => setConfirming(true)}>
            <Trash2 size={14}/>
        </Button>
    </span>
}

function SummaryCard({s, onEdit}: { s: any; onEdit: (summary: string) => void }) {
    const [editing, setEditing] = useState(false)
    const [text, setText] = useState(s.summary)
    return <div className={cardClass}>
        <div className="flex items-start justify-between gap-2">
            <div>
                <span className="type-caption text-primary/90">第 {s.number} 章</span>
                <b className="ml-2 font-serif">{s.title}</b>
            </div>
            {!editing && <Button variant="ghost" size="icon-xs" title="编辑摘要" aria-label="编辑摘要"
                                 className="text-muted-foreground"
                                 onClick={() => { setText(s.summary); setEditing(true) }}>
                <Pencil size={14}/>
            </Button>}
        </div>
        {editing ? (
            <div className="mt-2 space-y-2">
                <textarea rows={4} value={text} className={fieldClass} onChange={e => setText(e.target.value)}/>
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="xs" onClick={() => setEditing(false)}><X size={13}/>取消</Button>
                    <Button size="xs" onClick={() => { onEdit(text); setEditing(false) }}><Check size={13}/>保存</Button>
                </div>
            </div>
        ) : (
            <p className="mt-1.5 text-foreground/85">{s.summary}</p>
        )}
    </div>
}

function EventRow({e, subjectName, onUpdate, onDelete}: {
    e: any;
    subjectName?: string;
    onUpdate: (patch: any) => void;
    onDelete: () => void
}) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({description: e.description, story_time: e.story_time || '', event_type: e.event_type})
    const start = () => { setDraft({description: e.description, story_time: e.story_time || '', event_type: e.event_type}); setEditing(true) }
    const typeLabel = EVENT_TYPE_LABEL[e.event_type] || e.event_type || '故事事件'
    return <div className="grid gap-2 border-b border-line/70 py-4 first:pt-0 last:border-0 last:pb-0 sm:grid-cols-[85px_minmax(0,1fr)] sm:gap-3.5">
        <div className="type-caption text-muted-foreground">
            <div>第 {e.chapter_number} 章</div>
            {(e.story_time || e.created_at) && <div>{e.story_time || formatDateTime(e.created_at)}</div>}
        </div>
        <div className="min-w-0">
            <div className="flex items-start justify-between gap-2">
                <b className="type-caption font-semibold">{subjectName ? `${subjectName} · ${typeLabel}` : typeLabel}</b>
                <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
            </div>
            {editing ? (
                <div className="mt-2 space-y-2">
                    <input className={fieldClass} value={draft.event_type} placeholder="事件类型"
                           onChange={ev => setDraft({...draft, event_type: ev.target.value})}/>
                    <textarea rows={3} className={fieldClass} value={draft.description}
                              onChange={ev => setDraft({...draft, description: ev.target.value})}/>
                    <input className={fieldClass} value={draft.story_time} placeholder="故事内时间（可空）"
                           onChange={ev => setDraft({...draft, story_time: ev.target.value})}/>
                    <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="xs" onClick={() => setEditing(false)}><X size={13}/>取消</Button>
                        <Button size="xs" onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</Button>
                    </div>
                </div>
            ) : (
                <>
                    <p className="mt-1.5 type-caption text-foreground/80">{e.description}</p>
                    <span className={cn(chipClass, 'mt-2')}>{typeLabel}</span>
                </>
            )}
        </div>
    </div>
}

function ForeshadowCard({f, onUpdate, onDelete}: { f: any; onUpdate: (patch: any) => void; onDelete: () => void }) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({label: f.label, description: f.description, status: f.status, planned_payoff: f.planned_payoff || ''})
    const start = () => { setDraft({label: f.label, description: f.description, status: f.status, planned_payoff: f.planned_payoff || ''}); setEditing(true) }
    const resolved = f.status === 'resolved' || f.status === 'paid_off'
    return <div className={cn(cardClass, 'flex gap-3')}>
        <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full',
            resolved ? 'bg-moss' : f.status === 'abandoned' ? 'bg-muted-foreground' : 'bg-amber')}/>
        <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
                <b className="font-serif">{f.label}</b>
                <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
            </div>
            {editing ? (
                <div className="mt-2 space-y-2">
                    <input className={fieldClass} value={draft.label} placeholder="伏笔标签"
                           onChange={ev => setDraft({...draft, label: ev.target.value})}/>
                    <textarea rows={3} className={fieldClass} value={draft.description}
                              onChange={ev => setDraft({...draft, description: ev.target.value})}/>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <select className={fieldClass} value={draft.status} onChange={ev => setDraft({...draft, status: ev.target.value})}>
                            <option value="open">未回收</option>
                            <option value="revealed">已揭示</option>
                            <option value="paid_off">已回收</option>
                            <option value="abandoned">已废弃</option>
                        </select>
                        <input className={fieldClass} value={draft.planned_payoff} placeholder="计划回收（可空）"
                               onChange={ev => setDraft({...draft, planned_payoff: ev.target.value})}/>
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="xs" onClick={() => setEditing(false)}><X size={13}/>取消</Button>
                        <Button size="xs" onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</Button>
                    </div>
                </div>
            ) : (
                <>
                    <p className="mt-1 type-caption text-foreground/80">{f.description}</p>
                    <small className="mt-1.5 block type-caption text-muted-foreground">
                        第 {f.introduced_chapter} 章 · {FORESHADOW_STATUS_LABEL[f.status] || f.status}
                        {f.planned_payoff ? ` · 计划回收：${f.planned_payoff}` : ''}
                    </small>
                </>
            )}
        </div>
    </div>
}

function KnowledgeCard({k, onUpdate, onDelete}: { k: any; onUpdate: (patch: any) => void; onDelete: () => void }) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({character_name: k.character_name, fact: k.fact, source: k.source || '', certainty: k.certainty})
    const start = () => { setDraft({character_name: k.character_name, fact: k.fact, source: k.source || '', certainty: k.certainty}); setEditing(true) }
    return <div className={cardClass}>
        <div className="flex items-start justify-between gap-2">
            <span className="type-caption text-primary/90">第 {k.chapter_number} 章 · {k.character_name}</span>
            <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
        </div>
        {editing ? (
            <div className="mt-2 space-y-2">
                <input className={fieldClass} value={draft.character_name} placeholder="人物名"
                       onChange={ev => setDraft({...draft, character_name: ev.target.value})}/>
                <textarea rows={3} className={fieldClass} value={draft.fact}
                          onChange={ev => setDraft({...draft, fact: ev.target.value})}/>
                <div className="grid gap-2 sm:grid-cols-2">
                    <input className={fieldClass} value={draft.source} placeholder="信息来源（可空）"
                           onChange={ev => setDraft({...draft, source: ev.target.value})}/>
                    <input className={fieldClass} value={draft.certainty} placeholder="确定性"
                           onChange={ev => setDraft({...draft, certainty: ev.target.value})}/>
                </div>
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="xs" onClick={() => setEditing(false)}><X size={13}/>取消</Button>
                    <Button size="xs" onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</Button>
                </div>
            </div>
        ) : (
            <>
                <p className="mt-1.5 type-caption text-foreground/80">{k.fact}</p>
                <small className="mt-1.5 block type-caption text-muted-foreground">
                    来源：{k.source || '未注明'} · 确定性：{k.certainty}
                </small>
            </>
        )}
    </div>
}

type TabKey = 'events' | 'summaries' | 'foreshadowings' | 'knowledge'

type Props = {
    memory: Memory | null
    children: /* 待审核提案卡片 */ React.ReactNode[]
    onGoStudio: () => void
    onEditSummary: (chapterId: string, summary: string, updatedAt: string) => void
    onUpdateEvent: (id: string, patch: Record<string, unknown>) => void
    onDeleteEvent: (id: string) => void
    onUpdateForeshadowing: (id: string, patch: Record<string, unknown>) => void
    onDeleteForeshadowing: (id: string) => void
    onUpdateKnowledge: (id: string, patch: Record<string, unknown>) => void
    onDeleteKnowledge: (id: string) => void
}

export default function MemoryView(p: Props) {
    const m = p.memory
    const [tab, setTab] = useState<TabKey>('events')
    const pending = m?.pending_proposals || 0
    const events = m?.events ?? []
    const summaries = m?.summaries ?? []
    const foreshadowings = m?.foreshadowings ?? []
    const knowledge = m?.knowledge_changes ?? []

    const nameById = useMemo(() => {
        const map = new Map<string, string>()
        for (const c of m?.characters || []) map.set(c.id, c.name)
        for (const e of m?.entities || []) map.set(e.id, e.name)
        return map
    }, [m?.characters, m?.entities])

    const unresolved = foreshadowings.filter(f => !['paid_off', 'resolved', 'abandoned'].includes(f.status)).length
    const tabs: [TabKey, string, number][] = [
        ['events', '事件时间线', events.length],
        ['summaries', '章节摘要', summaries.length],
        ['foreshadowings', '伏笔索引', foreshadowings.length],
        ['knowledge', '人物知识边界', knowledge.length],
    ]

    return <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-6 lg:px-7">
        <PageHeader eyebrow="STORY MEMORY" title="记忆中心"
                    description="按事件、人物状态和伏笔追踪故事事实；待审核内容不会自动进入正式记忆。"/>

        <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-4">
                {p.children.length > 0 && (
                    <section className="space-y-3">
                        <div className="flex items-center gap-2">
                            <h2 className="m-0 font-serif type-heading">待审核记忆提案</h2>
                            <small className="type-caption text-muted-foreground">· {pending} 条待确认</small>
                        </div>
                        {p.children}
                    </section>
                )}

                <section className="wb-panel">
                    <div role="tablist" aria-label="记忆视图"
                         className="flex flex-wrap items-center gap-x-1 border-b border-line px-2 sm:px-4">
                        {tabs.map(([key, label, count]) => (
                            <button key={key} type="button" role="tab" aria-selected={tab === key}
                                    className={cn('relative h-12 shrink-0 px-2 type-caption font-medium transition-colors sm:px-2.5',
                                        tab === key
                                            ? 'text-primary after:absolute after:inset-x-1.5 after:bottom-0 after:h-[3px] after:rounded-full after:bg-primary'
                                            : 'text-muted-foreground hover:text-foreground')}
                                    onClick={() => setTab(key)}>
                                {label}
                                <span className="ml-1 type-caption text-muted-foreground">{count}</span>
                            </button>
                        ))}
                    </div>

                    <div className="p-4 sm:p-5">
                        {tab === 'events' && (
                            events.length === 0 ? <EmptyState text="暂无已确认事件。完成章节并从工作台提取记忆、由你批准后会出现在这里。"/> : (
                                <div>
                                    {events.slice(0, 30).map(e => (
                                        <EventRow key={e.id} e={e}
                                                  subjectName={e.subject_id ? (nameById.get(e.subject_id) || e.subject_id) : undefined}
                                                  onUpdate={patch => p.onUpdateEvent(e.id, patch)}
                                                  onDelete={() => p.onDeleteEvent(e.id)}/>
                                    ))}
                                </div>
                            )
                        )}
                        {tab === 'summaries' && (
                            summaries.length === 0 ? <EmptyState text="尚无已批准摘要。批准章节记忆提案后会生成逐章摘要。"/> : (
                                <div className="space-y-2.5">
                                    {summaries.map(s => (
                                        <SummaryCard key={s.id} s={s}
                                                     onEdit={summary => p.onEditSummary(s.id, summary, s.updated_at)}/>
                                    ))}
                                </div>
                            )
                        )}
                        {tab === 'foreshadowings' && (
                            foreshadowings.length === 0 ? <EmptyState text="暂无伏笔记录，可在提取并批准章节记忆后自动纳入。"/> : (
                                <div className="space-y-2.5">
                                    {foreshadowings.map(f => (
                                        <ForeshadowCard key={f.id} f={f}
                                                        onUpdate={patch => p.onUpdateForeshadowing(f.id, patch)}
                                                        onDelete={() => p.onDeleteForeshadowing(f.id)}/>
                                    ))}
                                </div>
                            )
                        )}
                        {tab === 'knowledge' && (
                            knowledge.length === 0 ? <EmptyState text="暂无人物知识记录，用于区分「读者知道」与「角色知道」。"/> : (
                                <div className="space-y-2.5">
                                    {knowledge.slice(0, 40).map((k, i) => (
                                        <KnowledgeCard key={k.id || i} k={k}
                                                       onUpdate={patch => p.onUpdateKnowledge(k.id, patch)}
                                                       onDelete={() => p.onDeleteKnowledge(k.id)}/>
                                    ))}
                                </div>
                            )
                        )}
                    </div>
                </section>
            </div>

            <aside className="space-y-3.5">
                <section className="wb-panel p-4">
                    <h3 className="m-0 mb-2.5 type-caption font-semibold">记忆状态</h3>
                    <p className="m-0 type-caption text-muted-foreground">
                        当前已确认事件 {events.length} 项；章节摘要 {summaries.length} 项；人物知识 {knowledge.length} 项；未回收伏笔 {unresolved} 项。
                    </p>
                    <div className="my-3.5 h-px bg-line"/>
                    <h3 className="m-0 mb-2.5 type-caption font-semibold">待审核记忆</h3>
                    <p className="m-0 type-caption text-muted-foreground">
                        {pending > 0
                            ? `有 ${pending} 条提案等待确认或丢弃。未批准的提案不会更新人物状态、事件账本或伏笔索引。`
                            : '当前没有待审核提案。正文完成后可在写作台点击「提取记忆」生成提案，再逐项确认。'}
                    </p>
                    <Button className="mt-3 w-full" size="sm" onClick={p.onGoStudio}>前往当前章节 →</Button>
                    <div className="my-3.5 h-px bg-line"/>
                    <h3 className="m-0 mb-2.5 type-caption font-semibold">作者拥有最终事实权</h3>
                    <p className="m-0 type-caption text-muted-foreground">
                        只有作者批准的内容才进入正式事实库；已批准的记忆可在此手动订正，发生冲突时保留旧事实并回查正文。
                    </p>
                </section>

                <section className="wb-panel p-4">
                    <h3 className="m-0 mb-2.5 type-caption font-semibold">检索范围</h3>
                    <p className="m-0 type-caption text-muted-foreground">
                        章节与已批准的事件、人物知识、伏笔、人物和实体档案均可按关键词检索；待审核提案不参与检索，语义检索为后续能力。
                    </p>
                </section>
            </aside>
        </div>
    </div>
}
