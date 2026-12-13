import {useState} from 'react'
import {BrainCircuit, Check, ClipboardCheck, Clock3, Layers3, Pencil, ScrollText, ShieldCheck, Trash2, X} from 'lucide-react'
import {cn} from '@/lib/utils'
import type {Memory} from '@/lib/types'

function Heading({icon: Icon, title, hint}: { icon: typeof Clock3; title: string; hint: string }) {
    return <div className="mb-3 flex items-center gap-2.5">
        <Icon size={17} className="text-amber"/>
        <div>
            <h3 className="font-serif text-base">{title}</h3>
            <small className="text-xs text-muted-foreground">{hint}</small>
        </div>
    </div>
}

const Empty = ({children}: { children: React.ReactNode }) =>
    <div className="rounded-lg border border-dashed border-line px-4 py-5 text-sm text-muted-foreground">{children}</div>

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const iconBtn = 'rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground'
const btnPrimary = 'rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90'
const btnGhost = 'rounded-md border border-line px-3 py-1 text-xs text-muted-foreground hover:bg-white/[0.06] hover:text-foreground'
const btnDanger = 'rounded-md bg-danger/90 px-3 py-1 text-xs font-medium text-destructive-foreground hover:bg-danger'

/** 卡片右上角的编辑/删除操作组 */
function CardActions({onEdit, onDelete, editing}: { onEdit: () => void; onDelete: () => void; editing: boolean }) {
    const [confirming, setConfirming] = useState(false)
    if (editing) return null
    if (confirming) return <span className="flex items-center gap-1 text-xs">
        <span className="text-muted-foreground">确认删除？</span>
        <button className={btnDanger} onClick={onDelete}>删除</button>
        <button className={btnGhost} onClick={() => setConfirming(false)}>取消</button>
    </span>
    return <span className="flex items-center gap-0.5">
        <button className={iconBtn} title="编辑" onClick={onEdit}><Pencil size={14}/></button>
        <button className={iconBtn} title="删除" onClick={() => setConfirming(true)}><Trash2 size={14}/></button>
    </span>
}

function SummaryCard({s, onEdit}: { s: any; onEdit: (summary: string) => void }) {
    const [editing, setEditing] = useState(false)
    const [text, setText] = useState(s.summary)
    return <div className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        <div className="flex items-start justify-between gap-2">
            <div>
                <span className="text-xs text-amber">第 {s.number} 章</span>
                <b className="ml-2">{s.title}</b>
            </div>
            {!editing && <button className={iconBtn} title="编辑摘要" onClick={() => { setText(s.summary); setEditing(true) }}><Pencil size={14}/></button>}
        </div>
        {editing ? (
            <div className="mt-2 space-y-2">
                <textarea rows={4} value={text} className={fieldClass} onChange={e => setText(e.target.value)}/>
                <div className="flex justify-end gap-2">
                    <button className={btnGhost} onClick={() => setEditing(false)}><X size={13}/>取消</button>
                    <button className={btnPrimary} onClick={() => { onEdit(text); setEditing(false) }}><Check size={13}/>保存</button>
                </div>
            </div>
        ) : (
            <p className="mt-1 leading-relaxed text-foreground/85">{s.summary}</p>
        )}
    </div>
}

function EventCard({e, onUpdate, onDelete}: { e: any; onUpdate: (patch: any) => void; onDelete: () => void }) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({description: e.description, story_time: e.story_time || '', event_type: e.event_type})
    const start = () => { setDraft({description: e.description, story_time: e.story_time || '', event_type: e.event_type}); setEditing(true) }
    return <div className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-amber">第 {e.chapter_number} 章 · {e.event_type}</span>
            <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
        </div>
        {editing ? (
            <div className="mt-2 space-y-2">
                <input className={fieldClass} value={draft.event_type} placeholder="事件类型" onChange={ev => setDraft({...draft, event_type: ev.target.value})}/>
                <textarea rows={3} className={fieldClass} value={draft.description} onChange={ev => setDraft({...draft, description: ev.target.value})}/>
                <input className={fieldClass} value={draft.story_time} placeholder="故事内时间（可空）" onChange={ev => setDraft({...draft, story_time: ev.target.value})}/>
                <div className="flex justify-end gap-2">
                    <button className={btnGhost} onClick={() => setEditing(false)}><X size={13}/>取消</button>
                    <button className={btnPrimary} onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</button>
                </div>
            </div>
        ) : (
            <>
                <p className="mt-1 leading-relaxed text-foreground/85">{e.description}</p>
                {e.story_time && <small className="text-xs text-muted-foreground">{e.story_time}</small>}
            </>
        )}
    </div>
}

function ForeshadowCard({f, onUpdate, onDelete}: { f: any; onUpdate: (patch: any) => void; onDelete: () => void }) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({label: f.label, description: f.description, status: f.status, planned_payoff: f.planned_payoff || ''})
    const start = () => { setDraft({label: f.label, description: f.description, status: f.status, planned_payoff: f.planned_payoff || ''}); setEditing(true) }
    return <div className="flex gap-3 rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full',
            f.status === 'resolved' || f.status === 'paid_off' ? 'bg-moss' : f.status === 'abandoned' ? 'bg-muted-foreground' : 'bg-amber')}/>
        <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
                <b>{f.label}</b>
                <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
            </div>
            {editing ? (
                <div className="mt-2 space-y-2">
                    <input className={fieldClass} value={draft.label} placeholder="伏笔标签" onChange={ev => setDraft({...draft, label: ev.target.value})}/>
                    <textarea rows={3} className={fieldClass} value={draft.description} onChange={ev => setDraft({...draft, description: ev.target.value})}/>
                    <div className="grid gap-2 sm:grid-cols-2">
                        <select className={fieldClass} value={draft.status} onChange={ev => setDraft({...draft, status: ev.target.value})}>
                            <option value="open">未回收</option>
                            <option value="revealed">已揭示</option>
                            <option value="paid_off">已回收</option>
                            <option value="abandoned">已废弃</option>
                        </select>
                        <input className={fieldClass} value={draft.planned_payoff} placeholder="计划回收（可空）" onChange={ev => setDraft({...draft, planned_payoff: ev.target.value})}/>
                    </div>
                    <div className="flex justify-end gap-2">
                        <button className={btnGhost} onClick={() => setEditing(false)}><X size={13}/>取消</button>
                        <button className={btnPrimary} onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</button>
                    </div>
                </div>
            ) : (
                <>
                    <p className="mt-0.5 text-foreground/85">{f.description}</p>
                    <small className="text-xs text-muted-foreground">第 {f.introduced_chapter} 章 · {f.status}</small>
                </>
            )}
        </div>
    </div>
}

function KnowledgeCard({k, onUpdate, onDelete}: { k: any; onUpdate: (patch: any) => void; onDelete: () => void }) {
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState({character_name: k.character_name, fact: k.fact, source: k.source || '', certainty: k.certainty})
    const start = () => { setDraft({character_name: k.character_name, fact: k.fact, source: k.source || '', certainty: k.certainty}); setEditing(true) }
    return <div className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        <div className="flex items-start justify-between gap-2">
            <span className="text-xs text-amber">第 {k.chapter_number} 章 · {k.character_name}</span>
            <CardActions editing={editing} onEdit={start} onDelete={onDelete}/>
        </div>
        {editing ? (
            <div className="mt-2 space-y-2">
                <input className={fieldClass} value={draft.character_name} placeholder="人物名" onChange={ev => setDraft({...draft, character_name: ev.target.value})}/>
                <textarea rows={3} className={fieldClass} value={draft.fact} onChange={ev => setDraft({...draft, fact: ev.target.value})}/>
                <div className="grid gap-2 sm:grid-cols-2">
                    <input className={fieldClass} value={draft.source} placeholder="信息来源（可空）" onChange={ev => setDraft({...draft, source: ev.target.value})}/>
                    <input className={fieldClass} value={draft.certainty} placeholder="确定性" onChange={ev => setDraft({...draft, certainty: ev.target.value})}/>
                </div>
                <div className="flex justify-end gap-2">
                    <button className={btnGhost} onClick={() => setEditing(false)}><X size={13}/>取消</button>
                    <button className={btnPrimary} onClick={() => { onUpdate(draft); setEditing(false) }}><Check size={13}/>保存</button>
                </div>
            </div>
        ) : (
            <>
                <p className="mt-1 leading-relaxed text-foreground/85">{k.fact}</p>
                <small className="text-xs text-muted-foreground">来源：{k.source || '未注明'} · 确定性：{k.certainty}</small>
            </>
        )}
    </div>
}

type Props = {
    memory: Memory | null
    children: /* 待审核提案卡片 */ React.ReactNode[]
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
    const pending = m?.pending_proposals || 0
    return <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <div className="text-[11px] tracking-widest text-muted-foreground">STORY MEMORY</div>
                <h1 className="font-serif text-xl">记忆中心</h1>
                <p className="mt-1 text-sm text-muted-foreground">将正文中发生的事沉淀为可查询的事实。AI 只提出建议，作者批准后才正式入库；已批准的记忆可在此手动订正。</p>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg border border-line bg-panel px-4 py-2.5">
                <BrainCircuit size={18} className="text-amber"/>
                <b className="font-serif text-lg">{pending}</b>
                <small className="text-xs text-muted-foreground">待审核提案</small>
            </div>
        </div>

        <div className="mb-8 flex gap-3 rounded-lg border border-moss/25 bg-moss/[0.06] px-4 py-3">
            <ShieldCheck size={20} className="mt-0.5 shrink-0 text-moss"/>
            <div className="text-sm">
                <b>作者拥有最终事实权</b>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    未批准的提案不会更新人物当前状态、事件账本或伏笔索引。建议逐章审核；已批准的事实可在此手动订正，发生冲突时保留旧事实并回查正文。
                </p>
            </div>
        </div>

        <section className="mb-8">
            <Heading icon={ClipboardCheck} title="待审核记忆提案" hint="摘要、事件、状态变化和伏笔"/>
            {p.children.length === 0 ? <Empty>暂无待确认记忆。</Empty> : <div className="space-y-4">{p.children}</div>}
        </section>

        <div className="grid gap-8 lg:grid-cols-2">
            <section>
                <Heading icon={ScrollText} title="章节摘要" hint="已批准的故事记录，可手动订正"/>
                {!m?.summaries.length ? <Empty>尚无已批准摘要。</Empty> : (
                    <div className="space-y-2">
                        {m.summaries.map(s => (
                            <SummaryCard key={s.id} s={s} onEdit={summary => p.onEditSummary(s.id, summary, s.updated_at)}/>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={Layers3} title="伏笔索引" hint="跟踪未回收线索，可手动订正"/>
                {!m?.foreshadowings.length ? <Empty>暂无伏笔记录。</Empty> : (
                    <div className="space-y-2">
                        {m.foreshadowings.map(f => (
                            <ForeshadowCard key={f.id} f={f}
                                            onUpdate={patch => p.onUpdateForeshadowing(f.id, patch)}
                                            onDelete={() => p.onDeleteForeshadowing(f.id)}/>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={Clock3} title="事件账本" hint="已确认的剧情事实，可手动订正"/>
                {!m?.events.length ? <Empty>暂无已确认事件。</Empty> : (
                    <div className="space-y-2">
                        {m.events.slice(0, 30).map(e => (
                            <EventCard key={e.id} e={e}
                                       onUpdate={patch => p.onUpdateEvent(e.id, patch)}
                                       onDelete={() => p.onDeleteEvent(e.id)}/>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={BrainCircuit} title="人物知识边界" hint="谁在什么时间知道了什么，可手动订正"/>
                {!m?.knowledge_changes.length ? <Empty>暂无人物知识记录。</Empty> : (
                    <div className="space-y-2">
                        {m.knowledge_changes.slice(0, 40).map((k, i) => (
                            <KnowledgeCard key={k.id || i} k={k}
                                           onUpdate={patch => p.onUpdateKnowledge(k.id, patch)}
                                           onDelete={() => p.onDeleteKnowledge(k.id)}/>
                        ))}
                    </div>
                )}
            </section>
        </div>
    </div>
}
