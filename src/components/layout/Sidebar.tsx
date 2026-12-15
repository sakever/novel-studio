import {useState} from 'react'
import {
    BookOpen, BrainCircuit, ChevronDown, Globe2, Library,
    PenLine, Plus, RefreshCw, Trash2, Users,
} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem,
    DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {cn} from '@/lib/utils'
import type {Chapter, Project, ViewKey} from '@/lib/types'

type Props = {
    projects: Project[]
    project: Project | null
    chapters: Chapter[]
    chapterId?: string
    view: ViewKey
    onSelectProject: (id: string) => void
    onNewProject: () => void
    onView: (view: ViewKey) => void
    onChooseChapter: (chapter: Chapter) => void
    onNewChapter: () => void
    onRefresh: () => void
    onDeleteProject: (id: string) => void
    pendingProposals: number
}

const NAV: [ViewKey, string, typeof PenLine][] = [
    ['studio', '创作工作台', PenLine],
    ['world', '世界观设定', Globe2],
    ['characters', '人物与实体', Users],
    ['memory', '记忆中心', BrainCircuit],
    ['methodology', '写作方法库', Library],
]

const statusDot: Record<string, string> = {
    draft: 'bg-amber',
    reviewed: 'bg-moss',
    published: 'bg-muted-foreground',
}

export default function Sidebar(p: Props) {
    const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
    return <div className="flex h-full w-full shrink-0 flex-col border-r border-line bg-panel text-sm lg:w-64">
        <div className="flex items-center gap-3 px-5 pb-4 pt-5">
            <div className="grid size-9 place-items-center rounded-[11px] bg-gradient-to-br from-primary/80 to-primary text-primary-foreground shadow-[0_7px_20px_rgba(105,88,255,.28)]">
                <BookOpen size={19}/>
            </div>
            <div className="leading-tight">
                <strong className="font-serif text-base">Novel Studio</strong>
                <small className="block text-[11px] tracking-widest text-muted-foreground">AI 小说创作助手</small>
            </div>
        </div>

        <div className="px-3">
            <div className="mb-1.5 px-2 text-xs text-muted-foreground">当前项目</div>
            <div className="flex items-center gap-1.5">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="h-10 flex-1 justify-between gap-2 bg-panel-raised"
                                aria-label="切换小说项目">
                            <span className="flex min-w-0 items-center gap-2">
                                <span
                                    className="flex size-6 shrink-0 items-center justify-center rounded bg-primary/15 font-serif text-primary">
                                    {p.project?.title?.slice(0, 1) || '＋'}
                                </span>
                                <span className="truncate">{p.project?.title || '创建第一本小说'}</span>
                            </span>
                            <ChevronDown size={14} className="shrink-0 text-muted-foreground"/>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                        {p.projects.length === 0 &&
                            <DropdownMenuLabel className="text-muted-foreground">还没有项目</DropdownMenuLabel>}
                        {p.projects.map(item => (
                            <DropdownMenuItem key={item.id} onClick={() => item.id !== p.project?.id && p.onSelectProject(item.id)}
                                             aria-selected={item.id === p.project?.id}
                                             className={cn(item.id === p.project?.id && 'bg-accent')}>
                                <span className="flex size-5 shrink-0 items-center justify-center rounded bg-primary/15 font-serif text-xs text-primary">
                                    {item.title.slice(0, 1)}
                                </span>
                                <span className="flex-1 truncate">{item.title}</span>
                                <small className="text-muted-foreground">{item.chapter_count || 0} 章</small>
                            </DropdownMenuItem>
                        ))}
                        {p.projects.length > 0 && <DropdownMenuSeparator/>}
                        <DropdownMenuItem onClick={p.onNewProject}>
                            <Plus size={14}/>创建新小说
                        </DropdownMenuItem>
                        {p.project && <>
                            <DropdownMenuSeparator/>
                            <DropdownMenuItem variant="destructive" onClick={() => setDeleteTarget(p.project)}>
                                <Trash2 size={14}/>删除当前小说
                            </DropdownMenuItem>
                        </>}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>

        <div className="mt-6 px-3">
            <div className="mb-1.5 px-2 text-xs text-muted-foreground">创作空间</div>
            <nav className="flex flex-col gap-0.5">
                {NAV.map(([key, label, Icon]) => (
                    <button key={key} type="button"
                            className={cn('flex items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors',
                                p.view === key
                                    ? 'bg-gradient-to-r from-primary/20 to-primary/5 text-primary'
                                    : 'text-foreground/75 hover:bg-white/5 hover:text-foreground')}
                            onClick={() => p.onView(key)}>
                        <Icon size={17}/>
                        <span className="flex-1">{label}</span>
                        {key === 'memory' && p.pendingProposals > 0 &&
                            <em className="rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-medium not-italic text-primary-foreground">
                                {p.pendingProposals}
                            </em>}
                    </button>
                ))}
            </nav>
        </div>

        <div className="mt-5 flex min-h-0 flex-1 flex-col border-t border-line px-3 pt-4">
            <div className="mb-1.5 flex items-center justify-between px-2 text-xs text-muted-foreground">
                章节目录
                <Button variant="ghost" size="icon" className="size-6" title="新建章节"
                        disabled={!p.project} onClick={p.onNewChapter}>
                    <Plus size={14}/>
                </Button>
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2">
                {p.chapters.length === 0 &&
                    <div className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
                        还没有章节<br/>点击上方 + 开始规划
                    </div>}
                {p.chapters.map(c => (
                    <button key={c.id} type="button" aria-current={p.chapterId === c.id ? 'page' : undefined}
                            className={cn('flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left transition-colors',
                                p.chapterId === c.id
                                    ? 'bg-primary/10 text-foreground'
                                    : 'text-foreground/70 hover:bg-white/5')}
                            onClick={() => p.onChooseChapter(c)}>
                        <span className="font-mono text-xs text-muted-foreground">{String(c.number).padStart(2, '0')}</span>
                        <span className="flex-1 truncate">{c.title}</span>
                        <i className={cn('size-1.5 shrink-0 rounded-full', statusDot[c.status] || 'bg-muted-foreground')}/>
                    </button>
                ))}
            </div>
        </div>

        <div className="border-t border-line px-5 py-4">
            <div className="flex items-center gap-2.5">
                <span className="size-1.5 rounded-full bg-moss shadow-[0_0_0_4px_rgba(100,198,154,.1)]"/>
                <div className="leading-tight">
                    <b className="text-xs font-medium">本地优先存储</b>
                    <small className="block text-[11px] text-muted-foreground">正文与记忆保存在此设备</small>
                </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Novel Studio · M1.1</span>
                <Button variant="ghost" size="icon" className="size-6" title="刷新数据" onClick={p.onRefresh}>
                    <RefreshCw size={13}/>
                </Button>
            </div>
        </div>

        <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>删除《{deleteTarget?.title}》？</AlertDialogTitle>
                    <AlertDialogDescription>
                        将永久删除这本小说及其所有章节、人物、记忆和本地文件，无法恢复。
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction variant="destructive"
                                       onClick={() => deleteTarget && p.onDeleteProject(deleteTarget.id)}>
                        删除
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
}
