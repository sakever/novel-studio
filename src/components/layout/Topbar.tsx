import {Check, CircleHelp, FilePlus2, Menu} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {cn} from '@/lib/utils'
import type {Chapter, Health, Project, ViewKey} from '@/lib/types'

const VIEW_LABEL: Record<ViewKey, string> = {
    studio: '创作工作台', world: '世界观设定', characters: '人物与实体',
    memory: '记忆中心', methodology: '写作方法库',
}

type Props = {
    view: ViewKey
    health: Health | null
    project: Project | null
    chapter: Chapter | null
    offline: boolean
    dirty: boolean
    busy: string
    onHelp: () => void
    onOpenNav: () => void
    onNewChapter: () => void
    onSave: () => void
}

export default function Topbar(p: Props) {
    const state = p.offline ? 'off' : p.project?.is_demo ? 'demo' : p.health?.llm_configured ? 'ready' : 'demo'
    const label = p.offline ? '服务未连接'
        : p.project?.is_demo ? '独立演示'
            : p.health?.llm_configured ? `API · ${p.health.llm_model}` : '演示模式 / 未配置 API'
    const inStudio = p.view === 'studio'
    return <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-panel/80 px-4 py-2.5 backdrop-blur sm:px-6">
        <Button variant="ghost" size="icon" className="size-8 lg:hidden" onClick={p.onOpenNav} aria-label="打开导航">
            <Menu size={19}/>
        </Button>
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
            <span className="shrink-0">我的创作</span>
            {p.project && <>
                <span className="hidden shrink-0 text-muted-foreground/50 sm:inline">›</span>
                <span className="hidden truncate sm:inline">{p.project.title}</span>
            </>}
            {inStudio && p.chapter && (
                <>
                    <span className="shrink-0 text-muted-foreground/50">›</span>
                    <b className="shrink-0 font-medium text-foreground">第 {p.chapter.number} 章</b>
                </>
            )}
            {!inStudio && <>
                <span className="shrink-0 text-muted-foreground/50">›</span>
                <b className="shrink-0 font-medium text-foreground">{VIEW_LABEL[p.view]}</b>
            </>}
        </div>
        <div className="ml-auto flex items-center gap-2">
            <div className={cn('flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-[11px]',
                state === 'ready' && 'border-moss/25 bg-moss/[0.07] text-moss',
                state === 'demo' && 'border-amber/30 text-amber',
                state === 'off' && 'border-danger/30 text-danger')}>
                <span className={cn('size-1.5 rounded-full',
                    state === 'ready' && 'bg-moss', state === 'demo' && 'bg-amber', state === 'off' && 'bg-danger')}/>
                <span className="hidden sm:inline">{label}</span>
            </div>
            {inStudio && p.project && p.chapter && (
                <>
                    <Button variant="outline" size="sm" onClick={p.onNewChapter} className="hidden md:inline-flex">
                        <FilePlus2 size={14}/>新建章节
                    </Button>
                    <Button size="sm" onClick={p.onSave} disabled={!!p.busy || !p.dirty} title="保存 (Ctrl+S)">
                        <Check size={14}/>{p.busy === 'save' ? '保存中…' : '保存草稿'}
                    </Button>
                </>
            )}
            <Button variant="ghost" size="sm" title="查看使用说明" onClick={p.onHelp} className="px-2.5 text-muted-foreground">
                <CircleHelp size={16}/><span className="hidden sm:inline">帮助</span>
            </Button>
        </div>
    </header>
}
