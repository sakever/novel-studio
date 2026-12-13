import {BookOpen, ClipboardCheck, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {formatDateTime, formatNumber, parseOutline} from '@/lib/utils'
import type {Chapter, Project} from '@/lib/types'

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
                        disabled={!!busy || confirmed || !hasBody} onClick={p.onExtract}>
                    提取记忆
                </Button>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted-foreground">
                基于当前章节、人物状态和已确认设定生成建议。生成结果需「采用并保存」后才会写入正文。
            </p>
        </section>
    </div>
}
