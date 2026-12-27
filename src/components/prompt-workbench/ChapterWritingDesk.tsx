import {useState} from 'react'
import {Check, FileText, ListTree, Sparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {isConflict} from '@/lib/api'
import {chapterDisplayName} from '@/lib/prompt-workbench/display'
import {flash} from '@/lib/toast'
import type {Chapter} from '@/lib/types'
import {cn} from '@/lib/utils'

type Props = {
    chapter: Chapter | null
    busy: string
    dirty: boolean
    onEdit: (patch: Partial<Chapter>) => void
    onSave: () => Promise<Chapter | null | undefined>
    onExtract: () => void
    memoryConfirmed: boolean
}

const STATUS_LABEL: Record<string, string> = {
    planning: '规划中', draft: '正文草稿', reviewed: '已审阅', published: '已定稿',
}

const editorClass = 'rounded-md border border-line/70 bg-background/30 outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50'

/** 章节写作台：左侧章纲、右侧正文并排编辑；沿用 App 的修订版本检查与冲突处理。 */
export default function ChapterWritingDesk({chapter, busy, dirty, onEdit, onSave, onExtract, memoryConfirmed}: Props) {
    const [saving, setSaving] = useState(false)
    const disabled = !!busy || saving

    if (!chapter) {
        return <section className="wb-panel flex h-full min-h-0 items-center justify-center">
            <Empty className="border-0 py-10 md:py-10">
                <EmptyHeader>
                    <EmptyMedia variant="icon"><FileText size={20}/></EmptyMedia>
                    <EmptyTitle className="type-heading">还没有选中章节</EmptyTitle>
                    <EmptyDescription>从左侧栏选择一章，或新建第一章后即可进入写作台。</EmptyDescription>
                </EmptyHeader>
            </Empty>
        </section>
    }

    const save = async () => {
        setSaving(true)
        try {
            await onSave()
            flash('章节已保存')
        } catch (e) {
            if (!isConflict(e)) flash(e instanceof Error ? e.message : '保存章节失败', 'error')
        } finally {
            setSaving(false)
        }
    }

    const bodyChars = chapter.body.replace(/\s/g, '').length
    const outlineChars = chapter.outline.replace(/\s/g, '').length

    return <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
        <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                <FileText size={15} className="shrink-0 text-primary"/>
                <input value={chapter.title} disabled={disabled} aria-label="章节标题"
                       className="min-w-0 flex-1 bg-transparent font-serif type-title outline-none placeholder:text-muted-foreground disabled:opacity-50"
                       placeholder={chapterDisplayName(chapter)}
                       onChange={event => onEdit({title: event.target.value})}/>
                <span className="hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 type-caption text-primary sm:inline">
                    {STATUS_LABEL[chapter.status] || chapter.status}
                </span>
            </div>
            <div className="flex shrink-0 items-center gap-3">
                {dirty && <span className="type-caption text-amber">未保存</span>}
                <Button type="button" size="sm" variant="outline"
                        disabled={disabled || !chapter.body.trim()}
                        title={!chapter.body.trim() ? '先写出章节正文，再提取记忆' : undefined}
                        onClick={onExtract}>
                    <Sparkles size={14}/>{busy === 'memory' ? '提取中…' : memoryConfirmed ? '重新提取记忆' : '提取记忆'}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={disabled || !dirty} onClick={() => void save()}>
                    <Check size={14}/>{saving ? '保存中…' : '保存章节'}
                </Button>
            </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
            <aside className="flex shrink-0 flex-col border-b border-line bg-panel-raised/25 lg:h-full lg:w-[320px] lg:border-b-0 lg:border-r">
                <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1.5 pt-3">
                    <span className="flex items-center gap-1.5 type-caption font-medium text-muted-foreground">
                        <ListTree size={14}/>本章章纲
                    </span>
                    <span className="type-caption text-muted-foreground">{outlineChars} 字</span>
                </div>
                <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
                    <textarea value={chapter.outline} disabled={disabled}
                              aria-label="章节章纲"
                              className={cn(editorClass, 'min-h-40 flex-1 resize-none p-3 font-serif type-body leading-relaxed lg:min-h-0')}
                              placeholder="本章目标、关键节拍与章末承接；也可以由拼接台回填更新。"
                              onChange={event => onEdit({outline: event.target.value})}/>
                    <p className="mt-2 type-caption text-muted-foreground">
                        写正文时可随时对照；章纲改动同样受修订版本检查保护。
                    </p>
                </div>
            </aside>

            <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-1.5 pt-3 lg:px-6">
                    <span className="flex items-center gap-1.5 type-caption font-medium text-muted-foreground">
                        <FileText size={14}/>章节正文
                    </span>
                    <span className="type-caption text-muted-foreground">{bodyChars} 字</span>
                </div>
                <div className="min-h-0 flex-1 px-3 pb-3 lg:px-6 lg:pb-5">
                    <div className="mx-auto flex h-full w-full max-w-[46em] flex-col">
                        <textarea value={chapter.body} disabled={disabled}
                                  aria-label="章节正文"
                                  className={cn(editorClass, 'min-h-[420px] flex-1 resize-none px-5 py-4 font-serif type-reading lg:min-h-0')}
                                  placeholder="直接写作，或把网页 AI 生成的正文回填到这里。"
                                  onChange={event => onEdit({body: event.target.value})}/>
                        <p className="mt-2 type-caption text-muted-foreground">
                            保存沿用现有章节保存接口与修订版本检查；修改未保存时不能向本章回填。提取记忆前会自动保存当前章节，结果作为待审核提案进入记忆中心。
                        </p>
                    </div>
                </div>
            </div>
        </div>
    </section>
}
