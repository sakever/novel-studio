import {useState} from 'react'
import {BookOpen, Check, ClipboardCheck, Copy, Search, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import SearchRail from './SearchRail'
import {cn, formatDateTime, formatNumber, parseOutline} from '@/lib/utils'
import type {Chapter, Project, SearchResult} from '@/lib/types'

type FillResult = {fragment: string; instruction: string}

type Props = {
    chapter: Chapter;
    project: Project | null;
    busy: string;
    confirmed: boolean;
    pendingCount: number;
    onOutline: () => void;
    onDraft: () => void;
    onReview: () => void;
    onExtract: () => void;
    onViewPrompt: () => void;
    onFill: () => void;
    fillResult: FillResult | null;
    onApplyFill: () => void;
    onCopyFill: () => void;
    onSearch: (query: string) => Promise<SearchResult[]>;
    onChooseSearchResult: (result: SearchResult) => void;
}

const STATUS_LABEL: Record<string, string> = {
    planning: '规划中', draft: '正文草稿', reviewed: '已审阅', published: '已定稿',
}

const railCard = 'wb-panel p-4'
const lineLabel = 'type-caption text-muted-foreground'
const lineValue = 'type-caption font-medium text-foreground/90'

type RailTab = 'assistant' | 'search'

const RAIL_TABS: [RailTab, string, typeof Sparkles][] = [
    ['assistant', '创作助手', Sparkles],
    ['search', '搜索前文', Search],
]

/** 章节工作台右侧栏：章节信息 + 「创作助手 / 搜索前文」标签页 */
export default function ChapterInfoRail(p: Props) {
    const {chapter, project, busy, confirmed} = p
    const [railTab, setRailTab] = useState<RailTab>('assistant')
    const outline = parseOutline(chapter.outline)
    const completeOutline = !outline || [outline.goal, ...outline.beats, outline.ending].every(part => part.trim())
    const percent = project ? Math.min(100, Math.round(((project.total_words || 0) / (project.target_words || 1)) * 100)) : 0
    const memoryState = confirmed ? '已确认记忆' : p.pendingCount > 0 ? '待审核记忆' : '未提取'
    const hasBody = !!chapter.body.trim()
    const hasOutline = !!chapter.outline.trim()
    const hasPlaceholder = /\{[\s\S]*?\}/.test(chapter.body)

    return <div className="space-y-4">
        <section className={railCard}>
            <h2 className="mb-3 flex items-center gap-2 border-b border-line pb-3 type-heading">
                <BookOpen size={16} className="text-primary"/>章节信息
            </h2>
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <span className={lineLabel}>章节状态</span>
                    <span className="flex items-center gap-1.5 type-caption font-medium text-primary">
                        <i className="size-1.5 rounded-full bg-primary"/>
                        {STATUS_LABEL[chapter.status] || chapter.status}
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className={lineLabel}>正文字数</span>
                    <strong className={lineValue}>{formatNumber(chapter.word_count || chapter.body.replace(/\s/g, '').length)} 字</strong>
                </div>
                <div className="flex items-center justify-between">
                    <span className={lineLabel}>更新时间</span>
                    <strong className={lineValue}>{formatDateTime(chapter.updated_at)}</strong>
                </div>
                <div className="flex items-center justify-between">
                    <span className={lineLabel}>记忆状态</span>
                    <strong className={lineValue}>{memoryState}</strong>
                </div>
            </div>
            {project && (
                <div className="mt-4 border-t border-line pt-3">
                    <div className="mb-1.5 flex items-center justify-between type-caption">
                        <span className={lineLabel}>项目进度</span>
                        <strong className={lineValue}>{formatNumber(project.total_words || 0)} / {formatNumber(project.target_words || 0)} 字</strong>
                    </div>
                    <Progress value={percent} aria-label="目标字数完成度"/>
                </div>
            )}
        </section>

        <section className="wb-panel">
            <div role="tablist" aria-label="创作助手与搜索"
                 className="flex border-b border-line px-2">
                {RAIL_TABS.map(([key, label, Icon]) => (
                    <button key={key} type="button" role="tab" aria-selected={railTab === key}
                            className={cn('relative flex h-11 flex-1 items-center justify-center gap-1.5 px-2 type-caption font-medium transition-colors',
                                railTab === key
                                    ? 'text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-primary'
                                    : 'text-muted-foreground hover:text-foreground')}
                            onClick={() => setRailTab(key)}>
                        <Icon size={14}/>{label}
                    </button>
                ))}
            </div>

            {railTab === 'assistant' ? (
                <div className="p-4">
                    <div className="space-y-2">
                        <Button variant="outline" size="sm" className="w-full justify-center" disabled={!!busy} onClick={p.onOutline}>
                            <WandSparkles size={15}/>生成章纲
                        </Button>
                        <Button size="sm" className="w-full justify-center"
                                disabled={!!busy || confirmed || !hasOutline || !completeOutline} onClick={p.onDraft}>
                            <Sparkles size={15}/>生成正文
                        </Button>
                        <Button variant="outline" size="sm" className="w-full justify-center"
                                disabled={!!busy || !hasBody} onClick={p.onReview}>
                            <ClipboardCheck size={15}/>审查本章
                        </Button>
                        <Button variant="outline" size="sm" className="w-full justify-center"
                                disabled={!!busy || !hasBody} onClick={p.onExtract}>
                            {confirmed ? '重新提取记忆' : '提取记忆'}
                        </Button>
                        <Button variant="outline" size="sm" className="w-full justify-center"
                                disabled={!!busy || !hasOutline} onClick={p.onViewPrompt}>
                            <ClipboardCheck size={15}/>查看生成入参
                        </Button>
                        <Button variant="outline" size="sm" className="w-full justify-center"
                                disabled={!!busy || !hasPlaceholder} onClick={p.onFill}>
                            <WandSparkles size={15}/>填充 {'{}'} 片段
                        </Button>
                    </div>
                    <p className="mt-4 border-t border-line pt-3 type-caption text-muted-foreground">
                        未配置 API？点「查看生成入参」→「复制全部」，粘贴到网页 AI 即可生成正文。站内生成结果需「采用并保存」后才会写入正文。
                    </p>

                    {p.fillResult && (
                        <div className="mt-4 border-t border-line pt-4">
                            <h3 className="mb-2 flex items-center justify-between gap-2 type-heading">
                                <span className="flex items-center gap-2"><WandSparkles size={15} className="text-primary"/>片段补写</span>
                                <span className="type-caption font-normal text-muted-foreground">填入正文</span>
                            </h3>
                            <p className="mb-2 type-caption text-muted-foreground">
                                写作要求：{p.fillResult.instruction}
                            </p>
                            <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-panel-raised px-3 py-2.5 font-serif type-body">{p.fillResult.fragment}</pre>
                            <div className="mt-3 flex gap-2">
                                <Button size="sm" className="flex-1" disabled={!!busy} onClick={p.onApplyFill}>
                                    <Check size={15}/>回填到正文
                                </Button>
                                <Button variant="outline" size="sm" onClick={p.onCopyFill}>
                                    <Copy size={14}/>复制
                                </Button>
                            </div>
                            <p className="mt-2 type-caption text-muted-foreground">回填会替换正文中第一个 {'{}'} 占位；替换后记得保存（Ctrl+S）。</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="p-4">
                    <SearchRail busy={busy} onSearch={p.onSearch} onChoose={p.onChooseSearchResult}/>
                </div>
            )}
        </section>
    </div>
}
