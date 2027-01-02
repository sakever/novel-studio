import {useMemo} from 'react'
import {AlertTriangle, Braces, Copy, FileText, Plus, RefreshCw, RotateCcw, Sparkles, Square, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import type {Chapter} from '@/lib/types'
import type {
    AssemblyResult,
    InputRuntime,
    InputSource,
    ManifestEntry,
    MaterialNode,
    PromptBlock,
    PromptTemplate,
} from '@/lib/prompt-workbench/types'
import {decodeInputSource, encodeInputSource, resolveChapterRef} from '@/lib/prompt-workbench/input-source'
import {chapterDisplayName} from '@/lib/prompt-workbench/display'
import {getNodePath, indexNodes} from '@/lib/prompt-workbench/selection'
import {cn} from '@/lib/utils'
import {badgeClass, fieldClass, helperClass, labelClass, panelTitleClass, selectClass, textareaClass} from './ui'

type Props = {
    templates: PromptTemplate[]
    template: PromptTemplate | null
    nodes: MaterialNode[]
    chapters: Chapter[]
    chapter: Chapter | null
    assembly: AssemblyResult | null
    inputs: Record<string, InputRuntime>
    promptText: string
    manualPrompt: string | null
    baseChanged: boolean
    promptView: 'blocks' | 'full'
    onPromptViewChange: (view: 'blocks' | 'full') => void
    generating: boolean
    onGenerate: () => void
    onStopGenerate: () => void
    onSelectTemplate: (templateId: string) => void
    onCreateTemplate: () => void
    onDuplicateTemplate: () => void
    onEditTemplate: () => void
    onDeleteTemplate: () => void
    onRestoreDefaults: () => void
    onManualPromptChange: (value: string) => void
    onRegenerate: () => void
    onSetInput: (blockKey: string, runtime: InputRuntime) => void
    onExcludeNode: (nodeId: string) => void
    onCopy: () => void
    onOpenDocument: () => void
}

const BLOCK_TYPE_LABEL: Record<PromptBlock['type'], string> = {
    text: '文本',
    material: '素材',
    input: '输入',
}

function inputRuntimeFor(block: Extract<PromptBlock, {type: 'input'}>, inputs: Record<string, InputRuntime>): InputRuntime {
    return inputs[block.key] ?? {source: block.defaultSource, customText: ''}
}

function InputBlockControl(p: {
    block: Extract<PromptBlock, {type: 'input'}>
    runtime: InputRuntime
    nodes: MaterialNode[]
    chapters: Chapter[]
    chapter: Chapter | null
    onSetInput: (key: string, runtime: InputRuntime) => void
    onOpenDocument: () => void
}) {
    const {block, runtime, nodes, chapters, chapter} = p
    const nodesById = useMemo(() => indexNodes(nodes), [nodes])
    const encoded = encodeInputSource(runtime.source)

    const previousChapter = useMemo(
        () => resolveChapterRef(chapters, chapter?.id ?? null, 'previous'),
        [chapters, chapter?.id],
    )

    const optionsValid = useMemo(() => {
        const valid = new Set<string>(['custom'])
        if (chapter) {
            valid.add('chapter:current:body')
            valid.add('chapter:current:outline')
            valid.add('chapter:previous:body')
            valid.add('chapter:previous:outline')
        }
        for (const item of chapters) {
            valid.add(`chapter:${item.id}:body`)
            valid.add(`chapter:${item.id}:outline`)
        }
        for (const node of nodes) valid.add(`node:${node.id}`)
        return valid
    }, [chapter, chapters, nodes])
    const sourceValid = optionsValid.has(encoded)

    const setSource = (value: string) => {
        const next = decodeInputSource(value)
        if (!next) return
        p.onSetInput(block.key, {...runtime, source: next})
    }

    const rawText = (() => {
        const source: InputSource = runtime.source
        if (source.type === 'custom') return runtime.customText
        if (source.type === 'chapter') {
            const found = resolveChapterRef(chapters, chapter?.id ?? null, source.chapterId)
            return found ? found[source.field] : ''
        }
        return nodesById.get(source.nodeId)?.content || ''
    })()

    const source = runtime.source
    const resolvedChapter = source.type === 'chapter'
        ? resolveChapterRef(chapters, chapter?.id ?? null, source.chapterId)
        : undefined

    return <div className="space-y-2.5">
        <label className="grid gap-1.5">
            <span className={labelClass}>输入来源</span>
            <select value={sourceValid ? encoded : '__invalid__'} className={selectClass}
                    onChange={event => setSource(event.target.value)}>
                {!sourceValid && <option value="__invalid__">（来源已失效，请重新选择）</option>}
                <optgroup label="自定义输入">
                    <option value="custom">自定义文本（临时输入）</option>
                </optgroup>
                {chapter && (
                    <optgroup label={`当前章节：${chapterDisplayName(chapter)}`}>
                        <option value="chapter:current:body">当前章节正文</option>
                        <option value="chapter:current:outline">当前章节章纲</option>
                    </optgroup>
                )}
                {chapter && previousChapter && (
                    <optgroup label={`上一章：${chapterDisplayName(previousChapter)}`}>
                        <option value="chapter:previous:body">上一章正文</option>
                        <option value="chapter:previous:outline">上一章章纲</option>
                    </optgroup>
                )}
                {chapters.length > 0 && (
                    <optgroup label="指定章节">
                        {chapters.flatMap(item => [
                            <option key={`${item.id}:body`} value={`chapter:${item.id}:body`}>
                                {chapterDisplayName(item)} · 正文
                            </option>,
                            <option key={`${item.id}:outline`} value={`chapter:${item.id}:outline`}>
                                {chapterDisplayName(item)} · 章纲
                            </option>,
                        ])}
                    </optgroup>
                )}
                {nodes.length > 0 && (
                    <optgroup label="素材节点">
                        {nodes.map(node => (
                            <option key={node.id} value={`node:${node.id}`}>
                                {getNodePath(nodes, node.id)}
                            </option>
                        ))}
                    </optgroup>
                )}
            </select>
        </label>

        {source.type === 'custom' ? (
            <textarea value={runtime.customText} rows={4}
                      aria-label={`${block.title || block.key} 自定义输入`}
                      className={cn(textareaClass, 'min-h-24 font-serif')}
                      placeholder="输入这次任务的要求、原文或补充说明…"
                      onChange={event => p.onSetInput(block.key, {...runtime, customText: event.target.value})}/>
        ) : (
            <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 type-caption text-muted-foreground">
                    <span>
                        {source.type === 'chapter'
                            ? `${resolvedChapter ? `${chapterDisplayName(resolvedChapter)} · ${source.field === 'body' ? '正文' : '章纲'}` : '章节不存在'} · ${rawText.trim().length} 字`
                            : `素材节点：${nodesById.get(source.nodeId)?.title || '不存在'} · ${rawText.trim().length} 字`}
                    </span>
                    {source.type === 'chapter' && resolvedChapter && resolvedChapter.id === chapter?.id && (
                        <button type="button" className="text-primary hover:underline" onClick={p.onOpenDocument}>
                            在「写作」中编辑
                        </button>
                    )}
                </div>
                <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-background/35 p-2.5 font-serif type-body text-foreground/90">
                    {rawText.trim() || '（内容为空）'}
                </pre>
            </div>
        )}
    </div>
}

function StaticBlockBody({entry}: {entry: ManifestEntry}) {
    return <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-background/35 p-2.5 type-caption text-foreground/85">
        {entry.text}
    </pre>
}

/** 拼接台：模板选择、分段组装/完整提示词切换、来源清单与复制。 */
export default function AssemblePanel(p: Props) {
    const {template, nodes, chapters, chapter, assembly} = p
    const nodesById = useMemo(() => indexNodes(nodes), [nodes])

    const header = <header className="space-y-3 border-b border-line p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={panelTitleClass}><Sparkles size={15} className="text-primary"/>拼接台</h2>
            <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" variant={p.promptView === 'blocks' ? 'default' : 'outline'} size="xs"
                        onClick={() => p.onPromptViewChange('blocks')}>分段视图</Button>
                <Button type="button" variant={p.promptView === 'full' ? 'default' : 'outline'} size="xs"
                        onClick={() => p.onPromptViewChange('full')}>完整提示词</Button>
            </div>
        </div>
        {template ? (
            <div className="flex flex-wrap items-center gap-1.5">
                <Select value={template.id} onValueChange={p.onSelectTemplate}>
                    <SelectTrigger className="h-8 min-w-40 flex-1 py-1 type-caption sm:max-w-64" size="sm" aria-label="选择任务模板">
                        <SelectValue placeholder="选择任务模板"/>
                    </SelectTrigger>
                    <SelectContent>
                        {p.templates.map(item => (
                            <SelectItem key={item.id} value={item.id}>
                                {item.name}{item.output_mode === 'json' ? ' · JSON' : ''}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button type="button" variant="outline" size="xs" onClick={p.onCreateTemplate}><Plus size={12}/>新建</Button>
                <Button type="button" variant="outline" size="xs" onClick={p.onDuplicateTemplate}>复制</Button>
                <Button type="button" variant="outline" size="xs" onClick={p.onEditTemplate}>编辑</Button>
                <Button type="button" variant="ghost" size="xs" onClick={p.onDeleteTemplate}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive">删除</Button>
                <Button type="button" variant="ghost" size="xs" onClick={p.onRestoreDefaults} title="补回被删除的内置模板，不覆盖已有模板">
                    <RotateCcw size={12}/>恢复默认
                </Button>
            </div>
        ) : null}
    </header>

    if (!template) {
        return <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
            {header}
            <Empty className="flex-1 border-0">
                <EmptyHeader>
                    <EmptyMedia variant="icon"><Sparkles size={20}/></EmptyMedia>
                    <EmptyTitle>还没有可用的任务模板</EmptyTitle>
                    <EmptyDescription>
                        新建一个自己的任务，或者恢复内置模板（续写、优化、细纲、一致性检查、生成人物、生成背景设定）。
                    </EmptyDescription>
                </EmptyHeader>
                <div className="flex flex-wrap justify-center gap-2">
                    <Button type="button" size="sm" onClick={p.onCreateTemplate}><Plus size={14}/>新建模板</Button>
                    <Button type="button" variant="outline" size="sm" onClick={p.onRestoreDefaults}>
                        <RotateCcw size={14}/>恢复默认模板
                    </Button>
                </div>
            </Empty>
        </section>
    }

    const warnings = assembly?.warnings || []
    const manualBanner = p.manualPrompt !== null && (
        <div className={cn('space-y-2 rounded-md border p-2.5 type-caption',
            p.baseChanged ? 'border-amber/40 bg-amber/[0.10] text-amber' : 'border-line bg-panel-raised/60 text-muted-foreground')}>
            <p className="flex items-start gap-1.5">
                <AlertTriangle size={14} className="mt-0.5 shrink-0"/>
                <span>
                    {p.promptView === 'full'
                        ? (p.baseChanged
                            ? '模板、素材或输入已经变化；当前提示词是手动编辑版本，不会被自动覆盖。'
                            : '当前为手动编辑版本；之后基础内容变化不会自动覆盖。')
                        : '当前复制使用的是手动编辑版本；分段视图展示的是自动组装结果。'}
                </span>
            </p>
            <Button type="button" variant="outline" size="xs" onClick={p.onRegenerate}>
                <RefreshCw size={12}/>重新组装（丢弃手改）
            </Button>
        </div>
    )

    return <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
        {header}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            {manualBanner}

            {p.promptView === 'blocks' && template && assembly && (
                <>
                    {!template.blocks.some(block => block.type === 'material') && (
                        <p className="rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">
                            当前模板没有素材槽位，左侧勾选不会拼入；可在「编辑模板」中添加素材块。
                        </p>
                    )}
                    {template.blocks.map((block, index) => {
                        const entry = assembly.entries[index]
                        if (!entry) return null
                        return <div key={block.id}
                                    className={cn('space-y-2.5 rounded-md border p-3',
                                        entry.included ? 'border-line bg-panel-raised/40' : 'border-dashed border-line bg-panel-raised/20')}>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className={badgeClass}>{BLOCK_TYPE_LABEL[block.type]}</span>
                                <strong className="min-w-0 flex-1 truncate type-body font-medium">
                                    {entry.title}
                                </strong>
                                {entry.included
                                    ? <span className="type-caption text-muted-foreground">{entry.charCount} 字</span>
                                    : <span className="type-caption text-amber">{entry.note || '未拼入'}</span>}
                            </div>

                            {block.type === 'text' && entry.included && (
                                <>
                                    <StaticBlockBody entry={entry}/>
                                    <p className={helperClass}>在「编辑模板」里修改这段固定提示词。</p>
                                </>
                            )}

                            {block.type === 'material' && (
                                <>
                                    {block.text.trim() && <p className="whitespace-pre-wrap type-caption text-muted-foreground">{block.text}</p>}
                                    <div className="flex flex-wrap items-center gap-1.5 type-caption text-muted-foreground">
                                        {block.kinds.length > 0
                                            ? <span>接收类型：{block.kinds.join(' / ')}</span>
                                            : <span>兜底：接收其余已选素材</span>}
                                    </div>
                                    {entry.included && entry.sources && entry.sources.length > 0 ? (
                                        <ul className="space-y-1.5">
                                            {entry.sources.map(source => {
                                                const node = nodesById.get(source.nodeId)
                                                const excerpt = (node?.content || '').trim().slice(0, 140)
                                                return <li key={`${block.id}-${source.nodeId}`}
                                                           className="rounded-md border border-line bg-background/30 px-2.5 py-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="min-w-0 flex-1 truncate type-caption font-medium text-foreground/90"
                                                              title={source.path}>{source.path}</span>
                                                        <span className="shrink-0 type-caption text-muted-foreground">{source.charCount} 字</span>
                                                        <button type="button"
                                                                className="inline-flex items-center gap-0.5 rounded-sm px-1 type-caption text-muted-foreground hover:bg-primary/10 hover:text-foreground"
                                                                aria-label={`从本次拼接排除 ${source.title}`}
                                                                onClick={() => p.onExcludeNode(source.nodeId)}>
                                                            <X size={11}/>排除
                                                        </button>
                                                    </div>
                                                    <p className="mt-1 line-clamp-2 type-caption text-muted-foreground">
                                                        {excerpt || '（分组节点，无自身正文）'}
                                                    </p>
                                                </li>
                                            })}
                                        </ul>
                                    ) : (
                                        <p className={helperClass}>
                                            从左侧勾选素材后，匹配该块筛选的内容会出现在这里。
                                        </p>
                                    )}
                                </>
                            )}

                            {block.type === 'input' && (
                                <InputBlockControl block={block}
                                                   runtime={inputRuntimeFor(block, p.inputs)}
                                                   nodes={nodes} chapters={chapters} chapter={chapter}
                                                   onSetInput={p.onSetInput} onOpenDocument={p.onOpenDocument}/>
                            )}

                        </div>
                    })}

                    {assembly.entries.slice(template.blocks.length).map(entry => (
                        <div key={entry.blockId} className="space-y-2 rounded-md border border-dashed border-line bg-background/25 p-3">
                            <div className="flex items-center gap-2">
                                {entry.blockId === 'output-contract'
                                    ? <Braces size={14} className="text-primary"/>
                                    : <FileText size={14} className="text-primary"/>}
                                <strong className="flex-1 type-body font-medium">{entry.title}</strong>
                                <span className="type-caption text-muted-foreground">{entry.charCount} 字</span>
                            </div>
                            <StaticBlockBody entry={entry}/>
                        </div>
                    ))}

                    {warnings.length > 0 && (
                        <div className="space-y-1 rounded-md border border-amber/30 bg-amber/[0.06] p-2.5">
                            <p className="flex items-center gap-1.5 type-caption font-medium text-amber">
                                <AlertTriangle size={13}/>拼接提示（{warnings.length}）
                            </p>
                            <ul className="list-disc space-y-0.5 pl-5 type-caption text-amber">
                                {warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}
                            </ul>
                        </div>
                    )}
                </>
            )}

            {p.promptView === 'full' && (
                <div className="space-y-2">
                    <label className="grid gap-1.5">
                        <span className={labelClass}>
                            最终提示词（可直接修改；复制内容以这里为准）
                        </span>
                        <textarea value={p.promptText} aria-label="完整提示词" spellCheck={false}
                                  className={cn(textareaClass, 'min-h-[52vh] resize-y font-mono type-body leading-relaxed')}
                                  placeholder="选择模板、勾选素材或填写输入后，这里会生成最终提示词。"
                                  onChange={event => p.onManualPromptChange(event.target.value)}/>
                    </label>
                    <p className={helperClass}>
                        {p.manualPrompt !== null
                            ? '手改内容已保留，基础变化不会自动覆盖；需要恢复自动组装时点上方「重新组装」。'
                            : '当前由模板、已选素材和输入自动生成；开始编辑即进入手动编辑版本。'}
                    </p>
                </div>
            )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel-raised/30 p-3">
            <div className="flex flex-wrap items-center gap-2 type-caption text-muted-foreground">
                {assembly ? (
                    <>
                        <span>总 {assembly.stats.chars} 字</span>
                        <span>· {assembly.stats.includedNodes} 个素材节点</span>
                        <span>· {assembly.stats.blocks} 段</span>
                        {warnings.length > 0 && <span className="text-amber">· {warnings.length} 条提示</span>}
                    </>
                ) : <span>正在计算拼接结果…</span>}
                <span className="text-muted-foreground/80">· {p.manualPrompt !== null ? '复制手改版' : '复制自动组装版'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {p.generating ? (
                    <Button type="button" size="sm" variant="outline" onClick={p.onStopGenerate} title="停止模型生成，保留已生成内容">
                        <Square size={12}/>停止生成
                    </Button>
                ) : (
                    <Button type="button" size="sm" variant="outline" disabled={!p.promptText.trim()}
                            onClick={p.onGenerate} title="使用当前完整提示词调用已配置的模型生成到右侧「回填结果」">
                        <Sparkles size={14}/>调用模型生成
                    </Button>
                )}
                <Button type="button" size="sm" disabled={!p.promptText.trim()} onClick={p.onCopy} title="复制当前完整提示词到剪贴板">
                    <Copy size={14}/>复制提示词
                </Button>
            </div>
        </footer>
    </section>
}
