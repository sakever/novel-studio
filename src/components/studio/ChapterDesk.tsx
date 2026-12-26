import {BookOpen, Check, ClipboardCheck, Sparkles, WandSparkles} from 'lucide-react'
import type {ReactNode} from 'react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {Kbd, KbdGroup} from '@/components/ui/kbd'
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

const fieldLabel = 'type-caption text-muted-foreground'
const fieldInput = 'h-10 w-full rounded-md border border-input bg-panel-raised px-3 type-body outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const fieldReadonly = 'flex h-10 w-full items-center rounded-md border border-line bg-panel-raised/70 px-3 type-body text-foreground/85'

export default function ChapterDesk(p: Props) {
    const {chapter, busy, tab, confirmed, dirty} = p
    const outline = parseOutline(chapter.outline)
    const preview = p.preview?.chapterId === chapter.id ? p.preview : null
    const completeOutline = !outline || [outline.goal, ...outline.beats, outline.ending].every(part => part.trim())
    const bodyWords = chapter.body.replace(/\s/g, '').length
    const hasPlaceholder = /\{[\s\S]*?\}/.test(chapter.body)
    const wordCount = formatNumber(bodyWords)
    const minutes = Math.max(1, Math.round(bodyWords / 300))
    const hasOutline = !!chapter.outline.trim()
    const hasBody = !!chapter.body.trim()

    const stepState: Record<EditorTab, 'done' | 'pending' | 'todo'> = {
        basic: chapter.title.trim() ? 'done' : 'todo',
        outline: !hasOutline ? 'todo' : completeOutline ? 'done' : 'pending',
        body: hasBody ? 'done' : 'todo',
        memory: confirmed ? 'done' : p.proposals.length > 0 ? 'pending' : 'todo',
    }

    return <section
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-panel shadow-panel">
        {/* 章头：章节定位 + 目标 + 保存入口 */}
        <header className="flex items-start gap-4 border-b border-line px-5 py-5 sm:px-7">
            <div className="wb-seal size-12 type-title" aria-hidden>{String(chapter.number).padStart(2, '0')}</div>
            <div className="min-w-0 flex-1">
                <span className="type-eyebrow text-muted-foreground">
                    第 {chapter.number} 章 · {STATUS_LABEL[chapter.status] || chapter.status}
                </span>
                <input aria-label="章节标题" value={chapter.title} disabled={!!busy}
                       className="block w-full bg-transparent font-serif type-display outline-none placeholder:text-muted-foreground disabled:opacity-60"
                       onChange={e => p.onEdit({title: e.target.value})}/>
                <p className="mt-1 truncate type-body text-muted-foreground">
                    {outline?.goal?.trim() || '尚未设定本章目标，可在「章节细纲」或「基础信息」中补充。'}
                </p>
            </div>
            <Button variant="outline" size="sm" disabled={!!busy || !dirty} onClick={p.onSave} title="保存 (Ctrl+S)"
                    className="shrink-0">
                <Check size={15}/>{busy === 'save' ? '保存中…' : '保存'}
            </Button>
        </header>

        {/* 工作流步骤标签：基础信息 → 章节细纲 → 章节正文 → 本章记忆 */}
        <div role="tablist" aria-label="章节视图"
             className="flex items-center gap-0.5 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6">
            {TABS.map(([key, label]) => {
                const state = stepState[key]
                const active = tab === key
                return <button key={key} type="button" role="tab" aria-selected={active}
                        className={cn('relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 type-caption font-medium transition-colors sm:px-3.5',
                            active
                                ? 'text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-full after:bg-primary'
                                : 'text-muted-foreground hover:text-foreground')}
                        onClick={() => p.onTab(key)}>
                    {state === 'done'
                        ? <Check size={12} className="text-moss"/>
                        : state === 'pending'
                            ? <span className="size-1.5 rounded-full bg-amber"/>
                            : <span className="size-1.5 rounded-full border border-line"/>}
                    {label}
                </button>
            })}
        </div>

        {preview && <PreviewPanel preview={preview} busy={busy} dirty={dirty} confirmed={confirmed}
                                  chapter={chapter} completeOutline={completeOutline}
                                  onPreview={p.onPreview} onAdopt={p.onAdopt} onStop={p.onStop}/>}

        <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'basic' && (
                <div className="mx-auto max-w-[46em] px-5 py-6 sm:px-6">
                    <h2 className="mb-5 flex items-center gap-2.5 type-heading">
                        <span aria-hidden className="h-5 w-1 rounded-xs bg-primary"/>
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
                                <span className="rounded-full bg-primary/10 px-2.5 py-1 type-caption text-primary">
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
                                          className="min-h-20 w-full resize-y rounded-md border border-input bg-panel-raised px-3 py-2.5 type-body outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"
                                          onChange={e => p.onEdit({
                                              outline: JSON.stringify({
                                                  ...outline,
                                                  goal: e.target.value
                                              })
                                          })}/>
                            </label>
                        ) : (
                            <p className="type-caption text-muted-foreground sm:col-span-2">
                                当前章纲是自由文本，本章目标请前往「章节细纲」编辑。
                            </p>
                        )}
                    </fieldset>
                    <p className="mt-5 type-caption text-muted-foreground">
                        基础信息用于帮助写作助手理解当前章节。修改后保存生效（Ctrl+S），状态由写作流程自动推进。
                    </p>
                </div>
            )}
            {tab === 'outline' && (outline ? (
                <fieldset disabled={!!busy} className="mx-auto max-w-[46em] px-5 py-6 sm:px-6">
                    <OutlineFields outline={outline} onChange={value => p.onEdit({outline: JSON.stringify(value)})}/>
                </fieldset>
            ) : (
                <div className="mx-auto max-w-[55em] space-y-4 px-5 py-6 sm:px-6">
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
                              className="min-h-48 w-full resize-y rounded-md border border-input bg-panel-raised px-3.5 py-3 font-serif type-reading focus-visible:outline-2 focus-visible:outline-ring"
                              onChange={e => p.onEdit({outline: e.target.value})}
                              placeholder="写下本章的目标、关键行动和章末承接。"/>
                </div>
            ))}
            {tab === 'body' && (
                <div className="mx-auto max-w-[55em] px-5 py-6 sm:px-6">
                    <textarea aria-label="正文编辑器" disabled={!!busy} value={chapter.body}
                              className="min-h-[58vh] w-full resize-none rounded-md border border-line/70 bg-background/35 px-5 py-5 font-serif type-reading outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/15"
                              onChange={e => p.onEdit({body: e.target.value})}
                              placeholder="从第一个行动写起，或根据章纲生成正文。"/>
                    {confirmed &&
                        <p className="mt-4 rounded-md border border-moss/30 bg-moss/[0.08] px-3 py-2 type-caption text-moss">
                            本章已有已确认记忆。修改正文后可重新提取记忆，确认新提案会替换本章已确认的摘要、事件与状态变化。
                        </p>}
                </div>
            )}
            {tab === 'memory' && (
                <div className="mx-auto max-w-[46em] px-5 py-6 sm:px-6">
                    {p.proposals.length ? (
                        <div className="space-y-4">
                            {confirmed &&
                                <p className="rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">
                                    确认下面的新提案后，将替换本章原先确认的记忆。
                                </p>}
                            {p.proposals}
                        </div>
                    ) : confirmed ? (
                        <div className="space-y-4">
                            <h3 className="flex items-center gap-2 font-serif type-heading"><BookOpen size={16} className="text-primary"/>已确认记忆</h3>
                            <p className="type-body text-foreground/90">{chapter.summary}</p>
                            <p className="type-caption text-muted-foreground">正文有改动时，可点击下方「重新提取记忆」生成新提案并确认同步。</p>
                            <Button onClick={p.onNext}>写下一章</Button>
                        </div>
                    ) : (
                        <Empty className="border-0 py-10 md:py-10">
                            <EmptyHeader>
                                <EmptyMedia variant="icon"><BookOpen size={20}/></EmptyMedia>
                                <EmptyTitle className="type-heading">尚未提取本章记忆</EmptyTitle>
                                <EmptyDescription>保存正文后，可提取短摘要、人物变化和伏笔。</EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    )}
                </div>
            )}
        </div>

        {/* 底部：字数与上下文操作 */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-panel-raised/50 px-5 py-3 sm:px-6">
            <div role="status" className="type-caption text-muted-foreground">
                {busy === 'outline' ? '正在整理短章纲…' : busy === 'memory' ? '正在核对正文事实…' : busy === 'draft' ? '正在生成正文…' : dirty ?
                    <span className="text-amber">有未保存修改</span> : `约 ${wordCount} 字 · 预计 ${minutes} 分钟阅读`}
            </div>
            <KbdGroup className="ml-2 hidden lg:inline-flex">
                <Kbd>Ctrl</Kbd>
                <span className="type-caption text-muted-foreground">+</span>
                <Kbd>S</Kbd>
                <span className="ml-1 type-caption text-muted-foreground">保存</span>
            </KbdGroup>
            <div className="ml-auto flex flex-wrap gap-2">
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
