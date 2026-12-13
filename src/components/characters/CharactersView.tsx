import {Clock3, Library, Plus, Users, WandSparkles} from 'lucide-react'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {cn} from '@/lib/utils'
import type {Character, Entity, Memory} from '@/lib/types'

type Props = {
    memory: Memory | null
    onEditCharacter: (character?: Character) => void
    onEditEntity: (entity?: Entity) => void
    onGenerate: () => void
}

function HistoryList({history}: { history: any[] | undefined }) {
    if (!history?.length) return null
    return <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer hover:text-foreground">状态历史 · {history.length} 条</summary>
        <div className="mt-2 space-y-1 border-l border-line pl-3">
            {history.slice(-6).map((h, i) => (
                <div key={i}>第 {h.chapter_number || '—'} 章 · {h.field}：{h.before_value || '未记录'} → {h.after_value}</div>
            ))}
        </div>
    </details>
}

export default function CharactersView(p: Props) {
    const {characters = [], entities = [], events = []} = p.memory || {}
    return <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <div className="text-[11px] tracking-widest text-muted-foreground">ENTITY INDEX</div>
                <h1 className="font-serif text-xl">人物与实体</h1>
                <p className="mt-1 text-sm text-muted-foreground">为重要角色、物品和地点建立稳定身份。状态变化由章节事件驱动。</p>
            </div>
            <div className="flex gap-2">
                <Button variant="outline" onClick={p.onGenerate}><WandSparkles size={16}/>AI 生成配角</Button>
                <Button variant="outline" onClick={() => p.onEditEntity()}><Plus size={16}/>新增实体</Button>
                <Button onClick={() => p.onEditCharacter()}><Plus size={16}/>新增人物</Button>
            </div>
        </div>

        <div className="mb-8 grid grid-cols-3 gap-4">
            {[[Users, characters.length, '人物档案'], [Library, entities.length, '物品 / 地点 / 势力'], [Clock3, events.length, '已确认事件']].map(([Icon, n, label]: any, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-3">
                    <Icon size={17} className="text-primary"/>
                    <b className="font-serif text-lg">{n}</b>
                    <small className="text-xs text-muted-foreground">{label}</small>
                </div>
            ))}
        </div>

        <h3 className="mb-3 font-serif text-base">人物档案</h3>
        {characters.length === 0 ? (
            <div className="mb-8 rounded-lg border border-dashed border-line px-4 py-6 text-sm text-muted-foreground">
                还没有人物档案。创建人物，或在章节记忆提案审核后纳入人物。
            </div>
        ) : (
            <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {characters.map(c => (
                    <div key={c.id} className="flex gap-3 rounded-lg border border-line bg-panel p-4">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-serif text-lg text-primary">
                            {c.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0 flex-1 space-y-2 text-sm">
                            <div className="flex items-center gap-2">
                                <b className="truncate">{c.name}</b>
                                <Badge variant="outline"
                                       className={cn('shrink-0 text-[11px]',
                                           c.status === 'alive' ? 'border-moss/40 text-moss' : 'border-danger/40 text-danger')}>
                                    {c.status === 'alive' ? '存活' : c.status === 'dead' ? '死亡' : c.status}
                                </Badge>
                            </div>
                            <small className="block text-xs text-muted-foreground">{c.role || '未分类'}</small>
                            <p className="line-clamp-3 text-foreground/85">{c.profile || '尚未补充人物描述。'}</p>
                            {Object.entries(c.current_state || {}).length > 0 &&
                                <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(c.current_state).slice(0, 4).map(([k, v]) => (
                                        <span key={k} className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                            {k}：{String(v)}
                                        </span>
                                    ))}
                                </div>}
                            <HistoryList history={c.history}/>
                            <Button variant="outline" size="sm" onClick={() => p.onEditCharacter(c)}>编辑档案</Button>
                        </div>
                    </div>
                ))}
            </div>
        )}

        <h3 className="mb-3 font-serif text-base">重要实体</h3>
        {entities.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-muted-foreground">
                暂无独立实体档案。已批准的记忆提案可以自动创建物品等实体条目。
            </div>
        ) : (
            <div className="space-y-2">
                {entities.map(e => (
                    <div key={e.id} className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
                        <div className="flex flex-wrap items-center gap-3">
                            <Badge className="shrink-0 bg-white/5 text-[11px] text-muted-foreground">{e.entity_type}</Badge>
                            <b>{e.name}</b>
                            <span className="min-w-0 flex-1 truncate text-muted-foreground">{e.profile}</span>
                            <small className="text-xs text-muted-foreground">{e.status}</small>
                            <Button variant="outline" size="sm" onClick={() => p.onEditEntity(e)}>编辑</Button>
                        </div>
                        <HistoryList history={e.history}/>
                    </div>
                ))}
            </div>
        )}
    </div>
}
