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
    const chapters = [...p.chapters].sort((a, b) => b.number - a.number)
    const chapterLabel = (c: Chapter) => {
        const title = c.title.trim()
        if (title && new RegExp(`^第\\s*${c.number}\\s*章`).test(title)) return title
        return title ? `第 ${c.number} 章 · ${title}` : `第 ${c.number} 章`
    }
    return <div className="flex h-full w-full shrink-0 flex-col border-r border-line bg-panel text-sm lg:w-[248px]">
        <div className="flex h-[72px] shrink-0 items-center gap-3 border-b border-line/60 px-5">
            <div className="grid size-[34px] place-items-center rounded-[11px] bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-lg shadow-primary/25">
                <BookOpen size={17}/>
            </div>
            <div className="leading-tight">
                <strong className="font-serif text-[17px] font-semibold">Novel Studio</strong>
                <small className="mt-0.5 block text-[9px] tracking-[1.4px] text-muted-foreground">LONGFORM WRITING OS</small>
            </div>
        </div>

        <div className="px-3.5 pb-3 pt-4">
            <div className="wb-eyebrow px-0.5 text-[10px]">当前项目</div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="mt-2 h-auto w-full justify-start gap-2.5 rounded-[10px] border-line bg-panel-raised px-2.5 py-2.5 text-left"
                            aria-label="切换小说项目">
                        <span className="grid size-[31px] shrink-0 place-items-center rounded-[9px] bg-gradient-to-br from-primary/45 to-primary/15 font-serif text-xs font-bold text-primary-foreground">
                            {p.project?.title?.slice(0, 1) || '＋'}
                        </span>
                        <span className="min-w-0 flex-1">
                            <b className="block truncate text-[13px] font-medium">{p.project?.title || '创建第一本小说'}</b>
                            {p.project && (
                                <small className="mt-0.5 block truncate text-[11px] font-normal text-muted-foreground">
                                    {p.project.genre || '未设题材'} · {p.chapters.length} 章
                                </small>
                            )}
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
                            <span className="grid size-5 shrink-0 place-items-center rounded bg-primary/15 font-serif text-xs text-primary">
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

        <nav className="px-2.5 py-1.5">
            <div className="px-2 pb-2 pt-1.5 text-xs text-muted-foreground">创作空间</div>
            <div className="flex flex-col gap-0.5">
                {NAV.map(([key, label, Icon]) => (
                    <button key={key} type="button"
                            aria-current={p.view === key ? 'page' : undefined}
                            className={cn('flex items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left text-[13px] transition-colors',
                                p.view === key
                                    ? 'bg-primary/15 text-primary shadow-[inset_2px_0_0_var(--primary)]'
                                    : 'text-foreground/70 hover:bg-white/[0.045] hover:text-foreground')}
                            onClick={() => p.onView(key)}>
                        <Icon size={16} className={p.view === key ? 'text-primary' : 'text-muted-foreground'}/>
                        <span className="flex-1">{label}</span>
                        {key === 'memory' && p.pendingProposals > 0 &&
                            <em className="rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-medium not-italic text-primary-foreground">
                                {p.pendingProposals}
                            </em>}
                    </button>
                ))}
            </div>
        </nav>

        <div className="mx-3.5 my-2 h-px bg-line"/>

        <div className="flex min-h-0 flex-1 flex-col px-2.5">
            <div className="mb-1.5 flex items-center justify-between px-2 pt-1 text-xs text-muted-foreground">
                章节目录
                <Button variant="ghost" size="icon-xs" className="text-muted-foreground" title="新建章节"
                        disabled={!p.project} onClick={p.onNewChapter}>
                    <Plus size={14}/>
                </Button>
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2">
                {chapters.length === 0 &&
                    <div className="px-2 py-6 text-center text-xs leading-relaxed text-muted-foreground">
                        还没有章节<br/>点击上方 + 开始规划
                    </div>}
                {chapters.map(c => (
                    <button key={c.id} type="button" aria-current={p.chapterId === c.id ? 'page' : undefined}
                            className={cn('flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-xs transition-colors',
                                p.chapterId === c.id
                                    ? 'bg-primary/15 text-foreground'
                                    : 'text-foreground/70 hover:bg-white/[0.045] hover:text-foreground')}
                            onClick={() => p.onChooseChapter(c)}>
                        <span className="font-mono text-[10px] text-muted-foreground">{String(c.number).padStart(2, '0')}</span>
                        <span className="flex-1 truncate">{chapterLabel(c)}</span>
                        <i className={cn('size-1.5 shrink-0 rounded-full', statusDot[c.status] || 'bg-muted-foreground')}/>
                    </button>
                ))}
            </div>
        </div>

        <div className="border-t border-line px-4 py-3.5">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="size-[7px] shrink-0 rounded-full bg-moss"/>
                <span>本地优先存储</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between pl-[15px] text-[11px] text-muted-foreground">
                <span>Novel Studio · M1.1</span>
                <Button variant="ghost" size="icon-xs" className="text-muted-foreground" title="刷新数据" onClick={p.onRefresh}>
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
