import {useEffect, useRef, useState} from 'react'
import {ClipboardPaste, FileText} from 'lucide-react'
import {api, isConflict} from '@/lib/api'
import {flash} from '@/lib/toast'
import {Button} from '@/components/ui/button'
import type {Chapter, Project} from '@/lib/types'
import type {PromptTemplate} from '@/lib/prompt-workbench/types'
import {chapterDisplayName} from '@/lib/prompt-workbench/display'
import {cn} from '@/lib/utils'
import {fieldClass, helperClass, labelClass, selectClass, textareaClass} from './ui'

type TargetMode = 'none' | 'chapter_body_append' | 'chapter_body_replace' | 'chapter_outline_replace' | 'new_world_setting' | 'new_methodology'

const TARGET_OPTIONS: Array<[TargetMode, string]> = [
    ['none', '不写入（只查看 / 复制）'],
    ['chapter_body_append', '追加到当前章节正文'],
    ['chapter_body_replace', '替换当前章节正文'],
    ['chapter_outline_replace', '替换当前章节章纲'],
    ['new_world_setting', '追加到世界观设定（新建小节）'],
    ['new_methodology', '保存为写作方法库条目'],
]

const VALID_MODES = new Set<TargetMode>(TARGET_OPTIONS.map(([mode]) => mode))

type Props = {
    projectId: string
    project: Project
    template: PromptTemplate
    chapter: Chapter | null
    dirty: boolean
    appBusy?: string
    rawOutput: string
    onRawOutputChange: (value: string) => void
    generating: boolean
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onRefreshSources: () => Promise<void>
    onHighlight?: (nodeIds: string[]) => void
    onOpenDocument: () => void
}

/** 文本回填：写入当前章节，或追加到世界观设定 / 写作方法库等现有数据来源。 */
export default function TextBackfillForm(p: Props) {
    const {projectId, template, chapter, dirty, rawOutput} = p
    const [targetMode, setTargetMode] = useState<TargetMode>('none')
    const [title, setTitle] = useState(template.name)
    const [appliedKey, setAppliedKey] = useState('')
    const [localBusy, setLocalBusy] = useState('')
    const [error, setError] = useState('')
    const outputRef = useRef<HTMLTextAreaElement>(null)

    // 流式生成时保持输出框滚动到最新内容。
    useEffect(() => {
        if (!p.generating || !outputRef.current) return
        outputRef.current.scrollTop = outputRef.current.scrollHeight
    }, [rawOutput, p.generating])

    useEffect(() => {
        const mode = template.default_backfill.mode
        setTargetMode(VALID_MODES.has(mode as TargetMode) ? mode as TargetMode : 'none')
        setTitle(template.name)
        setAppliedKey('')
        setLocalBusy('')
        setError('')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [template.id])

    const output = rawOutput.trim()
    let targetError = ''
    let targetLabel = '不写入'
    let previewNote = ''
    let resultPreview = ''
    let chapterUpdate: Partial<Chapter> | null = null

    if (targetMode === 'chapter_body_append' || targetMode === 'chapter_body_replace' || targetMode === 'chapter_outline_replace') {
        if (!chapter) {
            targetError = '当前没有章节，请先在侧栏新建或选择章节。'
        } else if (dirty) {
            targetError = '当前章节有未保存修改，请先在「写作」中保存或放弃修改，再回填。'
        }
        if (chapter) {
            const chapterName = chapterDisplayName(chapter)
            if (targetMode === 'chapter_body_append') {
                const before = chapter.body.replace(/\s/g, '').length
                const nextBody = [chapter.body.trim(), output].filter(Boolean).join('\n\n')
                resultPreview = nextBody
                targetLabel = `追加到「${chapterName}」正文`
                previewNote = `写入前 ${before} 字 → 写入后 ${nextBody.replace(/\s/g, '').length} 字（追加）`
                chapterUpdate = {body: nextBody}
            } else if (targetMode === 'chapter_body_replace') {
                const before = chapter.body.replace(/\s/g, '').length
                resultPreview = output
                targetLabel = `替换「${chapterName}」正文`
                previewNote = `写入前 ${before} 字 → 写入后 ${output.replace(/\s/g, '').length} 字（替换）`
                chapterUpdate = {body: output}
            } else {
                const before = chapter.outline.replace(/\s/g, '').length
                resultPreview = output
                targetLabel = `替换「${chapterName}」章纲`
                previewNote = `写入前 ${before} 字 → 写入后 ${output.replace(/\s/g, '').length} 字（替换）`
                chapterUpdate = {outline: output}
            }
        }
    } else if (targetMode === 'new_world_setting') {
        if (!title.trim()) targetError = '请填写世界观设定标题。'
        resultPreview = output
        targetLabel = `新建世界观设定「${title.trim() || '未命名'}」（写入「世界运行规则」分类）`
        previewNote = `新建设定条目：约 ${output.replace(/\s/g, '').length} 字；保存后可在世界观设定页继续添加子节点`
    } else if (targetMode === 'new_methodology') {
        if (!title.trim()) targetError = '请填写写作方法标题。'
        resultPreview = output
        targetLabel = `新建写作方法「${title.trim() || '未命名'}」（写入写作方法库，全局共享）`
        previewNote = `新建条目：约 ${output.replace(/\s/g, '').length} 字`
    }

    const canApply = !!output && !targetError && targetMode !== 'none' && !localBusy && !p.appBusy && !p.generating
    const actionKey = JSON.stringify([targetMode, title.trim(), output])
    const alreadyApplied = !!actionKey && appliedKey === actionKey

    const apply = async () => {
        if (!canApply || alreadyApplied) return
        const key = actionKey
        setLocalBusy('apply')
        setError('')
        try {
            if (targetMode === 'chapter_body_append' || targetMode === 'chapter_body_replace' || targetMode === 'chapter_outline_replace') {
                if (!chapterUpdate) return
                const saved = await p.onSaveChapter(chapterUpdate)
                if (!saved) throw new Error('章节保存未完成')
                setAppliedKey(key)
                flash(targetMode === 'chapter_body_append' ? '已追加到章节正文并保存'
                    : targetMode === 'chapter_body_replace' ? '已替换章节正文并保存' : '已替换章节章纲并保存')
            } else if (targetMode === 'new_world_setting') {
                const created = await api.saveWorldSetting(projectId, undefined, {
                    category: 'rules',
                    parent_id: null,
                    title: title.trim(),
                    content: output,
                }) as {id?: string}
                await p.onRefreshSources()
                if (created?.id) p.onHighlight?.([`world:setting:${created.id}`])
                setAppliedKey(key)
                flash('已写入世界观设定')
            } else if (targetMode === 'new_methodology') {
                const created = await api.createMethodology({
                    title: title.trim(),
                    content: output,
                    category: '自定义方法',
                    summary: '',
                    enabled: true,
                }) as {id?: string}
                await p.onRefreshSources()
                if (created?.id) p.onHighlight?.([`method:${created.id}`])
                setAppliedKey(key)
                flash('已保存到写作方法库')
            }
        } catch (e) {
            if (isConflict(e) && chapterUpdate) return
            const message = e instanceof Error ? e.message : '回填失败'
            setError(message)
            flash(message, 'error')
        } finally {
            setLocalBusy('')
        }
    }

    return <div className="space-y-4">
        <label className="grid gap-1.5">
            <span className="flex items-center justify-between gap-2">
                <span className={labelClass}>AI 输出文本</span>
                {p.generating && <span className="type-caption text-primary">实时接收中 · {output.length} 字</span>}
            </span>
            <textarea ref={outputRef} value={rawOutput} rows={7} aria-label="AI 输出文本"
                      readOnly={p.generating}
                      className={cn(textareaClass, 'min-h-36 font-serif', p.generating && 'opacity-80')}
                      placeholder={p.generating
                          ? '模型正在生成，正文会实时写入这里…'
                          : '点击拼接台「调用模型生成」，或把网页 AI 生成的正文粘贴到这里，然后在下面选择回填目标…'}
                      onChange={event => { p.onRawOutputChange(event.target.value); setError('') }}/>
        </label>

        <div className="grid gap-2">
            <label className="grid gap-1.5">
                <span className={labelClass}>回填目标</span>
                <select value={targetMode} className={selectClass} aria-label="回填目标"
                        onChange={event => { setTargetMode(event.target.value as TargetMode); setError('') }}>
                    {TARGET_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>

            {(targetMode === 'new_world_setting' || targetMode === 'new_methodology') && (
                <label className="grid gap-1.5">
                    <span className={labelClass}>{targetMode === 'new_world_setting' ? '设定标题' : '方法标题'}</span>
                    <input value={title} className={fieldClass}
                           placeholder={targetMode === 'new_world_setting' ? '例如：后院 / 潮汐历法' : '例如：场景目标法'}
                           onChange={event => setTitle(event.target.value)}/>
                    <span className={helperClass}>
                        {targetMode === 'new_world_setting'
                            ? '写入后可在「世界观设定」继续编辑、移动到其他分类或添加下级节点。'
                            : '写作方法库为全局共享；写入后可在「写作方法库」继续编辑或停用。'}
                    </span>
                </label>
            )}

            {targetMode.startsWith('chapter') && chapter && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-panel-raised/40 px-3 py-2 type-caption text-muted-foreground">
                    <span>{chapterDisplayName(chapter)}</span>
                    <button type="button" className="text-primary hover:underline" onClick={p.onOpenDocument}>打开写作台</button>
                </div>
            )}
        </div>

        {targetError && <p role="status" className="rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">{targetError}</p>}
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/[0.06] px-3 py-2 type-caption text-destructive">{error}</p>}

        {alreadyApplied && (
            <div className="space-y-1 rounded-md border border-moss/30 bg-moss/[0.08] p-3">
                <p className="type-caption font-medium text-moss">已回填：{targetLabel}</p>
                <p className={helperClass}>修改粘贴文本或回填目标后，可再次应用。</p>
            </div>
        )}

        {!alreadyApplied && output && targetMode !== 'none' && (
            <div className="space-y-2 rounded-md border border-line bg-panel-raised/40 p-3">
                <div className="flex items-start gap-2">
                    <FileText size={15} className="mt-0.5 shrink-0 text-primary"/>
                    <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="type-body font-medium text-foreground/90">{targetLabel}</p>
                        <p className={helperClass}>{previewNote}</p>
                    </div>
                </div>
                <details open>
                    <summary className="cursor-pointer type-caption text-muted-foreground">
                        {targetMode === 'chapter_body_append' || targetMode === 'chapter_body_replace' || targetMode === 'chapter_outline_replace'
                            ? '写入后的文本预览' : targetMode === 'new_world_setting' ? '将追加的 Markdown 小节' : '新建条目内容'}
                    </summary>
                    <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-background/40 p-2.5 font-serif type-body text-foreground/90">
                        {resultPreview || '（空）'}
                    </pre>
                </details>
            </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={helperClass}>
                {targetMode === 'none' ? '当前选择不写入；可复制正文后手动处理。' : '回填前请确认预览；章节保存仍受乐观并发保护。'}
            </span>
            <Button type="button" size="sm" disabled={!canApply || alreadyApplied} onClick={() => void apply()}>
                <ClipboardPaste size={14}/>
                {alreadyApplied ? '已回填' : localBusy ? '回填中…' : '确认回填'}
            </Button>
        </div>
    </div>
}
