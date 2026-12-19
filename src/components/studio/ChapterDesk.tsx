import {BookOpen, Check, ClipboardCheck, Sparkles, WandSparkles} from 'lucide-react'
import type {ReactNode} from 'react'
import {Button} from '@/components/ui/button'
import PreviewPanel from './PreviewPanel'
import OutlineFields from './OutlineFields'
import {cn, formatDateTime, formatNumber, parseOutline} from '@/lib/utils'
import type {Chapter, EditorTab, Preview} from '@/lib/types'

type Props = {
    chapter: Chapter;
    preview: Preview | null;
    busy: string;
    dirty: boolean;
    confirmed: boolean;
    tab: EditorTab;
    onTab: (tab: EditorTab) => void;
    onEdit: (edits: Partial<Chapter>) => void;
    onPreview: (preview: Preview | null) => void;
    onSave: () => void;
    onAdopt: () => void;
    onStop: () => void;
    onOutline: () => void;
    onDraft: () => void;
    onReview: () => void;
    onExtract: () => void;
    onFill: () => void;
    onNext: () => void;
    proposals: ReactNode[];
}

const TABS: [EditorTab, string][] = [
    ['basic', '基础信息'],
    ['outline', '章节细纲'],
    ['body', '章节正文'],
    ['memory', '本章记忆'],
]

const STATUS_LABEL: Record<string, string> = {
    planning: '规划中', draft: '正文草稿', reviewed: '已审阅', published: '已定稿',
}

const fieldLabel = 'text-xs text-muted-foreground'
const fieldInput = 'h-10 w-full rounded-lg border border-input bg-panel-raised px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const fieldReadonly = 'flex h-10 w-full items-center rounded-lg border border-line bg-black/15 px-3 text-sm text-foreground/85'

export default function ChapterDesk(p: Props) {
    const {chapter, busy, tab, confirmed, dirty} = p
    const outline = parseOutline(chapter.outline)
    const preview = p.preview?.chapterId === chapter.id ? p.preview : null
    const completeOutline = !outline || [outline.goal, ...outline.beats, outline.ending].every(part => part.trim())
    const bodyWords = chapter.body.replace(/\s/g, '').length
    const hasPlaceholder = /\{[\s\S]*?\}/.test(chapter.body)
    const wordCount = formatNumber(bodyWords)
    const minutes = Math.max(1, Math.round(bodyWords / 300))
    return <section
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-line bg-panel shadow-[0_16px_44px_rgba(0,0,0,.24)]">
        {/* hero 头区：章节定位 + 保存入口 */}
        <header className="hero-banner relative flex items-center gap-5 border-b border-line px-7 py-6">
            <div aria-hidden
                 className="grid size-14 shrink-0 place-items-center rounded-2xl border border-primary/25 bg-primary/15 text-primary">
                <BookOpen size={28}/>
            </div>
            <div className="min-w-0 flex-1">
                <span className="text-[11px] tracking-widest text-muted-foreground">第 {chapter.number} 章</span>
                <input aria-label="章节标题" value={chapter.title} disabled={!!busy}
                       className="block w-full bg-transparent font-serif text-2xl font-semibold outline-none placeholder:text-muted-foreground disabled:opacity-60"
                       onChange={e => p.onEdit({title: e.target.value})}/>
                <p className="mt-1 truncate text-[13px] text-muted-foreground">
                    {outline?.goal?.trim() || '尚未设定本章目标，可在「章节细纲」或「基础信息」中补充。'}
                </p>
            </div>
            <Button variant="outline" size="sm" disabled={!!busy || !dirty} onClick={p.onSave} title="保存 (Ctrl+S)"
                    className="shrink-0">
                <Check size={15}/>{busy === 'save' ? '保存中…' : '保存'}
            </Button>
        </header>

        {/* 标签页 */}
        <div role="tablist" aria-label="章节视图"
             className="flex items-center gap-1.5 border-b border-line px-6">
            {TABS.map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key}
                        className={cn('relative h-10 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors sm:px-4 sm:text-[13px]',
                            tab === key
                                ? 'bg-primary/15 text-foreground after:absolute after:inset-x-3.5 after:-bottom-px after:h-[3px] after:rounded-full after:bg-primary'
                                : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground')}
                        onClick={() => p.onTab(key)}>{label}</button>
            ))}
        </div>

        {preview && <PreviewPanel preview={preview} busy={busy} dirty={dirty} confirmed={confirmed}
                                  chapter={chapter} completeOutline={completeOutline}
                                  onPreview={p.onPreview} onAdopt={p.onAdopt} onStop={p.onStop}/>}

        <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'basic' && (
                <div className="mx-auto max-w-[46em] px-6 py-6">
                    <h2 className="mb-5 flex items-center gap-2.5 text-base font-bold">
                        <span aria-hidden className="h-5 w-1 rounded bg-gradient-to-b from-primary to-primary/40"/>
                        基础信息
                    </h2>
                    <fieldset disabled={!!busy} className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-1.5">
                            <span className={fieldLabel}>章节标题</span>
                            <input aria-label="章节标题" value={chapter.title} className={fieldInput}
                                   onChange={e => p.onEdit({title: e.target.value})}/>
                        </label>
                        <div className="grid content-start gap-1.5">
                            <span className={fieldLabel}>章节状态</span>
                            <div className={fieldReadonly}>
                                <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs text-primary">
                                    {STATUS_LABEL[chapter.status] || chapter.status}
                                </span>
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <span className={fieldLabel}>章节编号</span>
                            <div className={fieldReadonly}>第 {chapter.number} 章</div>
                        </div>
                        <div className="grid gap-1.5">
                            <span className={fieldLabel}>正文字数</span>
                            <div className={fieldReadonly}>{wordCount} 字</div>
                        </div>
                        <div className="grid gap-1.5">
                            <span className={fieldLabel}>更新时间</span>
                            <div className={fieldReadonly}>{formatDateTime(chapter.updated_at)}</div>
                        </div>
                        {outline ? (
                            <label className="grid gap-1.5 sm:col-span-2">
                                <span className={fieldLabel}>本章目标（与「章节细纲」同步）</span>
                                <textarea rows={2} value={outline.goal}
                                          className="min-h-20 w-full resize-y rounded-lg border border-input bg-panel-raised px-3 py-2.5 text-sm leading-relaxed outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"
                                          onChange={e => p.onEdit({
                                              outline: JSON.stringify({
                                                  ...outline,
                                                  goal: e.target.value
                                              })
                                          })}/>
                            </label>
                        ) : (
                            <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
                                当前章纲是自由文本，本章目标请前往「章节细纲」编辑。
                            </p>
                        )}
                    </fieldset>
                    <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                        基础信息用于帮助写作助手理解当前章节。修改后保存生效（Ctrl+S），状态由写作流程自动推进。
                    </p>
                </div>
            )}
            {tab === 'outline' && (outline ? (
                <fieldset disabled={!!busy} className="mx-auto max-w-[46em] px-6 py-6">
                    <OutlineFields outline={outline} onChange={value => p.onEdit({outline: JSON.stringify(value)})}/>
                </fieldset>
            ) : (
                <div className="mx-auto max-w-[55em] space-y-4 px-6 py-6">
                    {!chapter.outline &&
                        <Button variant="outline" size="sm" disabled={!!busy}
                                onClick={() => p.onEdit({
                                    outline: JSON.stringify({
                                        goal: '',
                                        beats: ['', ''],
                                        ending: ''
                                    })
                                })}>
                            手写短章纲
                        </Button>}
                    <textarea aria-label="章纲编辑器" disabled={!!busy} value={chapter.outline}
                              className="min-h-48 w-full resize-y rounded-lg border border-input bg-panel-raised px-3 py-2.5 font-serif text-[17px] leading-loose focus-visible:outline-2 focus-visible:outline-ring"
                              onChange={e => p.onEdit({outline: e.target.value})}
                              placeholder="写下本章的目标、关键行动和章末承接。"/>
                </div>
            ))}
            {tab === 'body' && (
                <div className="mx-auto max-w-[55em] px-6 py-6">
                    <textarea aria-label="正文编辑器" disabled={!!busy} value={chapter.body}
                              className="min-h-[60vh] w-full resize-none bg-transparent font-serif text-[17px] leading-[2] outline-none placeholder:text-muted-foreground"
                              onChange={e => p.onEdit({body: e.target.value})}
                              placeholder="从第一个行动写起，或根据章纲生成正文。"/>
                    {confirmed &&
                        <p className="mt-4 rounded-lg border border-moss/30 bg-moss/10 px-3 py-2 text-xs text-moss">
                            本章已有已确认记忆。修改正文后可重新提取记忆，确认新提案会替换本章已确认的摘要、事件与状态变化。
                        </p>}
                </div>
            )}
            {tab === 'memory' && (
                <div className="mx-auto max-w-[46em] px-6 py-6">
                    {p.proposals.length ? (
                        <div className="space-y-4">
                            {confirmed &&
                                <p className="rounded-lg border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-amber">
                                    确认下面的新提案后，将替换本章原先确认的记忆。
                                </p>}
                            {p.proposals}
                        </div>
                    ) : confirmed ? (
                        <div className="space-y-4">
                            <h3 className="font-serif text-base">已确认记忆</h3>
                            <p className="text-sm leading-relaxed text-foreground/85">{chapter.summary}</p>
                            <p className="text-xs text-muted-foreground">正文有改动时，可点击下方「重新提取记忆」生成新提案并确认同步。</p>
                            <Button onClick={p.onNext}>写下一章</Button>
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">保存正文后，可提取短摘要、人物变化和伏笔。</p>
                    )}
                </div>
            )}
        </div>

        {/* 底部：字数与上下文操作 */}
        <div className="flex items-center gap-2 border-t border-line bg-black/[0.16] px-6 py-3">
            <div role="status" className="text-xs text-muted-foreground">
                {busy === 'outline' ? '正在整理短章纲…' : busy === 'memory' ? '正在核对正文事实…' : busy === 'draft' ? '正在生成正文…' : dirty ?
                    <span className="text-amber">有未保存修改</span> : `约 ${wordCount} 字 · 预计 ${minutes} 分钟阅读`}
            </div>
            <div className="ml-auto flex gap-2">
                {tab === 'outline' && <>
                    <Button variant="outline" size="sm" onClick={p.onOutline} disabled={!!busy}>
                        <WandSparkles size={15}/>生成章纲
                    </Button>
                    <Button size="sm" onClick={p.onDraft}
                            disabled={!!busy || confirmed || !chapter.outline.trim() || !completeOutline}>
                        <Sparkles size={15}/>生成正文
                    </Button>
                </>}
                {tab === 'body' && <>
                    <Button variant="outline" size="sm" onClick={p.onFill} disabled={!!busy || !hasPlaceholder}>
                        <WandSparkles size={15}/>填充 {'{}'} 片段
                    </Button>
                    <Button variant="outline" size="sm" onClick={p.onReview} disabled={!!busy || !chapter.body.trim()}>
                        <ClipboardCheck size={15}/>审查本章
                    </Button>
                    <Button size="sm" onClick={p.onExtract} disabled={!!busy || !chapter.body.trim()}>
                        {confirmed ? '重新提取记忆' : '提取记忆'}
                    </Button>
                </>}
                {tab === 'memory' &&
                    <Button variant="outline" size="sm" onClick={p.onExtract} disabled={!!busy || !chapter.body.trim()}>
                        {p.proposals.length || confirmed ? '重新提取记忆' : '提取记忆'}
                    </Button>}
            </div>
        </div>
    </section>
}
