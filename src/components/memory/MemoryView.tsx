import {BrainCircuit, ClipboardCheck, Clock3, Layers3, ScrollText, ShieldCheck} from 'lucide-react'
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

type Props = {
    memory: Memory | null
    children: /* 待审核提案卡片 */ React.ReactNode[]
}

export default function MemoryView(p: Props) {
    const m = p.memory
    const pending = m?.pending_proposals || 0
    return <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <div className="text-[11px] tracking-widest text-muted-foreground">STORY MEMORY</div>
                <h1 className="font-serif text-xl">记忆中心</h1>
                <p className="mt-1 text-sm text-muted-foreground">将正文中发生的事沉淀为可查询的事实。AI 只提出建议，作者批准后才正式入库。</p>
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
                    未批准的提案不会更新人物当前状态、事件账本或伏笔索引。建议逐章审核，发生冲突时保留旧事实并回查正文。
                </p>
            </div>
        </div>

        <section className="mb-8">
            <Heading icon={ClipboardCheck} title="待审核记忆提案" hint="摘要、事件、状态变化和伏笔"/>
            {p.children.length === 0 ? <Empty>暂无待确认记忆。</Empty> : <div className="space-y-4">{p.children}</div>}
        </section>

        <div className="grid gap-8 lg:grid-cols-2">
            <section>
                <Heading icon={ScrollText} title="章节摘要" hint="已批准的故事记录"/>
                {!m?.summaries.length ? <Empty>尚无已批准摘要。</Empty> : (
                    <div className="space-y-2">
                        {m.summaries.map(s => (
                            <div key={s.id} className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
                                <span className="text-xs text-amber">第 {s.number} 章</span>
                                <b className="ml-2">{s.title}</b>
                                <p className="mt-1 leading-relaxed text-foreground/85">{s.summary}</p>
                            </div>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={Layers3} title="伏笔索引" hint="跟踪未回收线索"/>
                {!m?.foreshadowings.length ? <Empty>暂无伏笔记录。</Empty> : (
                    <div className="space-y-2">
                        {m.foreshadowings.map(f => (
                            <div key={f.id} className="flex gap-3 rounded-lg border border-line bg-panel px-4 py-3 text-sm">
                                <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full',
                                    f.status === 'resolved' ? 'bg-moss' : f.status === 'abandoned' ? 'bg-muted-foreground' : 'bg-amber')}/>
                                <div>
                                    <b>{f.label}</b>
                                    <p className="mt-0.5 text-foreground/85">{f.description}</p>
                                    <small className="text-xs text-muted-foreground">第 {f.introduced_chapter} 章 · {f.status}</small>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={Clock3} title="事件账本" hint="已确认的剧情事实"/>
                {!m?.events.length ? <Empty>暂无已确认事件。</Empty> : (
                    <div className="space-y-2">
                        {m.events.slice(0, 30).map(e => (
                            <div key={e.id} className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
                                <span className="text-xs text-amber">第 {e.chapter_number} 章 · {e.event_type}</span>
                                <p className="mt-1 leading-relaxed text-foreground/85">{e.description}</p>
                                {e.story_time && <small className="text-xs text-muted-foreground">{e.story_time}</small>}
                            </div>
                        ))}
                    </div>
                )}
            </section>
            <section>
                <Heading icon={BrainCircuit} title="人物知识边界" hint="谁在什么时间知道了什么"/>
                {!m?.knowledge_changes.length ? <Empty>暂无人物知识记录。</Empty> : (
                    <div className="space-y-2">
                        {m.knowledge_changes.slice(0, 40).map((k, i) => (
                            <div key={k.id || i} className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
                                <span className="text-xs text-amber">第 {k.chapter_number} 章 · {k.character_name}</span>
                                <p className="mt-1 leading-relaxed text-foreground/85">{k.fact}</p>
                                <small className="text-xs text-muted-foreground">来源：{k.source || '未注明'} · 确定性：{k.certainty}</small>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    </div>
}
