import {BookOpen, Check, ClipboardCheck, Copy, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {formatDateTime, formatNumber, parseOutline} from '@/lib/utils'
import type {Chapter, Project} from '@/lib/types'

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
}

const STATUS_LABEL: Record<string, string> = {
    planning: '规划中', draft: '正文草稿', reviewed: '已审阅', published: '已定稿',
}

const railCard = 'rounded-2xl border border-line bg-panel p-4'
const lineLabel = 'text-xs text-muted-foreground'
const lineValue = 'text-xs font-medium text-foreground/90'

/** 章节工作台右侧栏：章节信息 + 创作助手（全部真实数据与操作） */
export default function ChapterInfoRail(p: Props) {
    const {chapter, project, busy, confirmed} = p
    const outline = parseOutline(chapter.outline)
    const completeOutline = !outline || [outline.goal, ...outline.beats, outline.ending].every(part => part.trim())
    const percent = project ? Math.min(100, Math.round(((project.total_words || 0) / (project.target_words || 1)) * 100)) : 0
    const memoryState = confirmed ? '已确认记忆' : p.pendingCount > 0 ? '待审核记忆' : '未提取'
    const hasBody = !!chapter.body.trim()
    const hasOutline = !!chapter.outline.trim()
    const hasPlaceholder = /\{[\s\S]*?\}/.test(chapter.body)
    return <div className="space-y-4">
        <section className={railCard}>
            <h2 className="mb-3 flex items-center gap-2 border-b border-line pb-3 text-sm font-bold">
                <BookOpen size={16} className="text-primary"/>章节信息
            </h2>
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <span className={lineLabel}>章节状态</span>
                    <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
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
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className={lineLabel}>项目进度</span>
                        <strong className={lineValue}>{formatNumber(project.total_words || 0)} / {formatNumber(project.target_words || 0)} 字</strong>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{width: `${percent}%`}}/>
                    </div>
                </div>
            )}
        </section>

        <section className={`${railCard} ai-rail-glow relative overflow-hidden`}>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold">
                <Sparkles size={17} className="text-primary"/>创作助手
            </h2>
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
                        disabled={!!busy || confirmed || !hasPlaceholder} onClick={p.onFill}>
                    <WandSparkles size={15}/>填充 {'{}'} 片段
                </Button>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted-foreground">
                生成结果需「采用并保存」后才会写入正文；入参预览可核对方法论是否生效。
            </p>
        </section>

        {p.fillResult && (
            <section className={railCard}>
                <h2 className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3 text-sm font-bold">
                    <span className="flex items-center gap-2"><WandSparkles size={15} className="text-primary"/>片段补写</span>
                    <span className="text-[11px] font-normal text-muted-foreground">填入正文</span>
                </h2>
                <p className="mb-2 text-[11px] leading-relaxed text-muted-foreground">
                    写作要求：{p.fillResult.instruction}
                </p>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-3 py-2.5 font-serif text-[13px] leading-relaxed">{p.fillResult.fragment}</pre>
                <div className="mt-3 flex gap-2">
                    <Button size="sm" className="flex-1" disabled={!!busy} onClick={p.onApplyFill}>
                        <Check size={15}/>回填到正文
                    </Button>
                    <Button variant="outline" size="sm" onClick={p.onCopyFill}>
                        <Copy size={14}/>复制
                    </Button>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">回填会替换正文中第一个 {'{}'} 占位；替换后记得保存（Ctrl+S）。</p>
            </section>
        )}
    </div>
}
