import {useState} from 'react'
import {Check, FileText} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {isConflict} from '@/lib/api'
import {chapterDisplayName} from '@/lib/prompt-workbench/display'
import {flash} from '@/lib/toast'
import type {Chapter} from '@/lib/types'
import {cn} from '@/lib/utils'
import {fieldClass, helperClass, labelClass, textareaClass} from './ui'

type Props = {
    chapter: Chapter | null
    busy: string
    dirty: boolean
    onEdit: (patch: Partial<Chapter>) => void
    onSave: () => Promise<Chapter | null | undefined>
}

const STATUS_LABEL: Record<string, string> = {
    planning: '规划中', draft: '正文草稿', reviewed: '已审阅', published: '已定稿',
}

/** 当前章节文档编辑器：直接写作与保存，继续使用 App 的乐观并发与冲突对话框。 */
export default function ChapterDocumentEditor({chapter, busy, dirty, onEdit, onSave}: Props) {
    const [saving, setSaving] = useState(false)
    const disabled = !!busy || saving

    if (!chapter) {
        return <Empty className="border-0 py-10 md:py-10">
            <EmptyHeader>
                <EmptyMedia variant="icon"><FileText size={20}/></EmptyMedia>
                <EmptyTitle className="type-heading">还没有选中章节</EmptyTitle>
                <EmptyDescription>从左侧栏选择一章，或新建第一章后即可直接写作与回填。</EmptyDescription>
            </EmptyHeader>
        </Empty>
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

    return <div className="flex h-full min-h-0 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
                <FileText size={15} className="shrink-0 text-primary"/>
                <strong className="truncate type-body font-medium">{chapterDisplayName(chapter)}</strong>
                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 type-caption text-primary">
                    {STATUS_LABEL[chapter.status] || chapter.status}
                </span>
            </div>
            <div className="flex items-center gap-2">
                {dirty && <span className="type-caption text-amber">未保存</span>}
                <Button type="button" size="sm" variant="outline" disabled={disabled || !dirty} onClick={() => void save()}>
                    <Check size={14}/>{saving ? '保存中…' : '保存章节'}
                </Button>
            </div>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            <label className="grid gap-1.5">
                <span className={labelClass}>章节标题</span>
                <input value={chapter.title} disabled={disabled} className={fieldClass}
                       placeholder="章节标题"
                       onChange={event => onEdit({title: event.target.value})}/>
            </label>
            <label className="grid gap-1.5">
                <span className="flex items-center justify-between type-caption text-muted-foreground">
                    <span>章节章纲</span><span>{outlineChars} 字</span>
                </span>
                <textarea value={chapter.outline} disabled={disabled} rows={5}
                          className={cn(textareaClass, 'min-h-28')}
                          placeholder="本章目标、关键节拍与章末承接；也可以由任务结果回填。"
                          onChange={event => onEdit({outline: event.target.value})}/>
            </label>
            <label className="grid gap-1.5">
                <span className="flex items-center justify-between type-caption text-muted-foreground">
                    <span>章节正文</span><span>{bodyChars} 字</span>
                </span>
                <textarea value={chapter.body} disabled={disabled}
                          className={cn(textareaClass, 'min-h-[42vh] resize-y font-serif type-reading')}
                          placeholder="直接写作，或把网页 AI 生成的正文回填到这里。"
                          onChange={event => onEdit({body: event.target.value})}/>
            </label>
            <p className={helperClass}>
                保存沿用现有章节保存接口与修订版本检查；修改未保存时不能向本章回填。
            </p>
        </div>
    </div>
}
