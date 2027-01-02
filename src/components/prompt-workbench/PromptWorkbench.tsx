import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {AlertTriangle, Layers, LoaderCircle, PenLine, RefreshCw} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/components/ui/resizable'
import {api} from '@/lib/api'
import {readModelStream} from '@/lib/modelStream'
import {flash} from '@/lib/toast'
import {useMediaQuery} from '@/hooks/useMediaQuery'
import type {Chapter, Memory, Methodology, Project, ViewKey} from '@/lib/types'
import type {GenerationState, InputRuntime, PromptTemplate, SelectionMap} from '@/lib/prompt-workbench/types'
import {buildPrompt} from '@/lib/prompt-workbench/assembly'
import {buildMaterialView} from '@/lib/prompt-workbench/material-view'
import {pruneSelection, toggleSelection} from '@/lib/prompt-workbench/selection'
import MaterialTree from './MaterialTree'
import AssemblePanel from './AssemblePanel'
import TemplateEditorSheet, {type TemplateEditorMode} from './TemplateEditorSheet'
import BackfillPanel from './BackfillPanel'
import ChapterWritingDesk from './ChapterWritingDesk'
import {cn} from '@/lib/utils'

type Props = {
    project: Project
    chapters: Chapter[]
    chapter: Chapter | null
    busy: string
    dirty: boolean
    onEditChapter: (patch: Partial<Chapter>) => void
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onOpenView: (view: ViewKey) => void
    onExtract: () => void
    memoryConfirmed: boolean
    onSourcesChanged: () => Promise<void>
    onConfirmModelCall: (title: string, body: string, confirmLabel: string, action: () => void) => void
}

type StoredWorkspace = {
    selection?: SelectionMap
    lastTemplateId?: string | null
    inputsByTemplate?: Record<string, Record<string, InputRuntime>>
}

const EMPTY_INPUTS: Record<string, InputRuntime> = {}
const workspaceKey = (projectId: string) => `novel-studio:workbench:${projectId}`

function readWorkspace(projectId: string): StoredWorkspace {
    try {
        const raw = localStorage.getItem(workspaceKey(projectId))
        if (!raw) return {}
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' ? parsed as StoredWorkspace : {}
    } catch {
        return {}
    }
}

/**
 * 提示词拼接工作台：
 * 素材树从世界观设定、人物与实体、记忆中心、写作方法库派生；
 * 这里只维护用户的任务模板、当前勾选与输入，以及文本/JSON 回填。
 */
export default function PromptWorkbench({
    project, chapters, chapter, busy, dirty, onEditChapter, onSaveChapter, onOpenView, onExtract, memoryConfirmed, onSourcesChanged,
    onConfirmModelCall,
}: Props) {
    const [sourceProject, setSourceProject] = useState<Project | null>(null)
    const [memory, setMemory] = useState<Memory | null>(null)
    const [methodologies, setMethodologies] = useState<Methodology[]>([])
    const [templates, setTemplates] = useState<PromptTemplate[]>([])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [reloadToken, setReloadToken] = useState(0)
    const [hydrated, setHydrated] = useState(false)

    const [currentTemplateId, setCurrentTemplateId] = useState<string | null>(null)
    const [selection, setSelection] = useState<SelectionMap>({})
    const [inputsByTemplate, setInputsByTemplate] = useState<Record<string, Record<string, InputRuntime>>>({})
    const [manualPrompt, setManualPrompt] = useState<string | null>(null)
    const [promptView, setPromptView] = useState<'blocks' | 'full'>('blocks')
    const [rawOutput, setRawOutput] = useState('')
    const [reasoningOutput, setReasoningOutput] = useState('')
    const [generation, setGeneration] = useState<GenerationState>({status: 'idle'})
    const generationControllerRef = useRef<AbortController | null>(null)
    const [studioMode, setStudioMode] = useState<'write' | 'assemble'>('write')
    const [mobilePane, setMobilePane] = useState<'materials' | 'assemble' | 'right'>('assemble')
    const [templateEditor, setTemplateEditor] = useState<{mode: TemplateEditorMode; source: PromptTemplate | null} | null>(null)
    const [highlightIds, setHighlightIds] = useState<string[]>([])
    const wide = useMediaQuery('(min-width: 1280px)')
    const lastDerivedRef = useRef('')

    const nodes = useMemo(
        () => sourceProject && memory ? buildMaterialView({project: sourceProject, memory, methodologies}) : [],
        [sourceProject, memory, methodologies],
    )

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setLoadError('')
        Promise.all([
            api.listPromptTemplates(project.id),
            api.getProject(project.id),
            api.getMemory(project.id),
            api.listMethodologies(),
        ])
            .then(([loadedTemplates, loadedProject, loadedMemory, loadedMethodologies]) => {
                if (cancelled) return
                setSourceProject(loadedProject)
                setMemory(loadedMemory)
                setMethodologies(loadedMethodologies)
                setTemplates(loadedTemplates)
                const loadedNodes = buildMaterialView({project: loadedProject, memory: loadedMemory, methodologies: loadedMethodologies})
                const stored = readWorkspace(project.id)
                const validTemplates = new Set(loadedTemplates.map(template => template.id))
                const nextInputs: Record<string, Record<string, InputRuntime>> = {}
                if (stored.inputsByTemplate && typeof stored.inputsByTemplate === 'object') {
                    for (const [templateId, value] of Object.entries(stored.inputsByTemplate)) {
                        if (validTemplates.has(templateId) && value && typeof value === 'object') {
                            nextInputs[templateId] = value
                        }
                    }
                }
                const storedSelection = stored.selection && typeof stored.selection === 'object' ? stored.selection : {}
                setSelection(pruneSelection(loadedNodes, storedSelection))
                setInputsByTemplate(nextInputs)
                const nextTemplateId = stored.lastTemplateId && validTemplates.has(stored.lastTemplateId)
                    ? stored.lastTemplateId
                    : loadedTemplates[0]?.id ?? null
                setCurrentTemplateId(nextTemplateId)
                setManualPrompt(null)
                setHydrated(true)
                setLoading(false)
            })
            .catch(error => {
                if (cancelled) return
                setLoadError(error instanceof Error ? error.message : '加载工作台数据失败')
                setLoading(false)
            })
        return () => { cancelled = true }
    }, [project.id, reloadToken])

    useEffect(() => {
        if (!hydrated) return
        const timer = window.setTimeout(() => {
            try {
                localStorage.setItem(workspaceKey(project.id), JSON.stringify({
                    selection,
                    lastTemplateId: currentTemplateId,
                    inputsByTemplate,
                }))
            } catch { /* localStorage 不可用时忽略持久化 */ }
        }, 100)
        return () => window.clearTimeout(timer)
    }, [hydrated, project.id, selection, currentTemplateId, inputsByTemplate])

    const refreshSources = useCallback(async () => {
        const [nextProject, nextMemory, nextMethodologies] = await Promise.all([
            api.getProject(project.id),
            api.getMemory(project.id),
            api.listMethodologies(),
        ])
        const nextNodes = buildMaterialView({project: nextProject, memory: nextMemory, methodologies: nextMethodologies})
        setSourceProject(nextProject)
        setMemory(nextMemory)
        setMethodologies(nextMethodologies)
        setSelection(prev => pruneSelection(nextNodes, prev))
        await onSourcesChanged()
    }, [project.id, onSourcesChanged])

    const reloadTemplates = useCallback(async () => {
        const list = await api.listPromptTemplates(project.id)
        setTemplates(list)
        setCurrentTemplateId(prev => prev && list.some(template => template.id === prev) ? prev : list[0]?.id ?? null)
        setInputsByTemplate(prev => {
            const valid = new Set(list.map(template => template.id))
            const next = {...prev}
            for (const key of Object.keys(next)) if (!valid.has(key)) delete next[key]
            return next
        })
    }, [project.id])

    const effectiveChapters = useMemo(() => {
        if (!chapter) return chapters
        if (!chapters.some(item => item.id === chapter.id)) {
            return [...chapters, chapter].sort((a, b) => a.number - b.number)
        }
        return chapters.map(item => item.id === chapter.id ? chapter : item)
    }, [chapters, chapter])

    const template = useMemo(
        () => templates.find(item => item.id === currentTemplateId) || null,
        [templates, currentTemplateId],
    )
    const currentInputs = template ? (inputsByTemplate[template.id] || EMPTY_INPUTS) : EMPTY_INPUTS

    const assembly = useMemo(() => {
        if (!template) return null
        return buildPrompt({
            nodes,
            template,
            selection,
            inputs: currentInputs,
            chapters: effectiveChapters,
            currentChapterId: chapter?.id ?? null,
        })
    }, [nodes, template, selection, currentInputs, effectiveChapters, chapter?.id])

    const derivedPrompt = assembly?.prompt ?? ''
    useEffect(() => {
        if (manualPrompt === null) lastDerivedRef.current = derivedPrompt
    }, [derivedPrompt, manualPrompt])

    const baseChanged = manualPrompt !== null && derivedPrompt !== lastDerivedRef.current
    const promptText = manualPrompt ?? derivedPrompt

    const selectTemplate = (templateId: string) => {
        setCurrentTemplateId(templateId)
        setManualPrompt(null)
    }

    const handleToggleNode = (nodeId: string, include: boolean) => {
        setSelection(prev => toggleSelection(nodes, prev, nodeId, include))
    }

    const handleExcludeNode = (nodeId: string) => {
        setSelection(prev => toggleSelection(nodes, prev, nodeId, false))
    }

    const handleSetInput = useCallback((blockKey: string, runtime: InputRuntime) => {
        if (!currentTemplateId) return
        setInputsByTemplate(prev => ({
            ...prev,
            [currentTemplateId]: {...(prev[currentTemplateId] || {}), [blockKey]: runtime},
        }))
    }, [currentTemplateId])

    const handleManualPromptChange = (value: string) => {
        if (manualPrompt === null) lastDerivedRef.current = derivedPrompt
        setManualPrompt(value)
    }

    const handleRegenerate = () => {
        setManualPrompt(null)
        lastDerivedRef.current = derivedPrompt
    }

    // 切换模板时停止正在进行的生成并清空输出区
    useEffect(() => {
        const controller = generationControllerRef.current
        generationControllerRef.current = null
        controller?.abort()
        setRawOutput('')
        setReasoningOutput('')
        setGeneration({status: 'idle'})
    }, [currentTemplateId])

    useEffect(() => () => {
        const controller = generationControllerRef.current
        generationControllerRef.current = null
        controller?.abort()
    }, [])

    const startGeneration = async (prompt: string) => {
        generationControllerRef.current?.abort()
        const controller = new AbortController()
        generationControllerRef.current = controller
        setRawOutput('')
        setReasoningOutput('')
        setGeneration({status: 'streaming'})
        try {
            const response = await api.generateStream(project.id, {prompt}, controller.signal)
            const done = await readModelStream(response, text => {
                if (generationControllerRef.current === controller) setRawOutput(prev => prev + text)
            }, text => {
                if (generationControllerRef.current === controller) setReasoningOutput(prev => prev + text)
            })
            if (generationControllerRef.current !== controller) return
            generationControllerRef.current = null
            setGeneration({status: 'done', model: done.model, isDemo: done.is_demo})
            flash(done.is_demo ? '演示模式未调用真实模型' : '模型生成完成，请检查后回填')
        } catch (error) {
            if (generationControllerRef.current !== controller) return
            generationControllerRef.current = null
            if (controller.signal.aborted) {
                setGeneration({status: 'stopped'})
                flash('已停止生成，已保留已生成内容', 'info')
            } else {
                const message = error instanceof Error ? error.message : '模型生成失败'
                setGeneration({status: 'error', message})
                flash(message, 'error')
            }
        }
    }

    const stopGeneration = () => {
        generationControllerRef.current?.abort()
    }

    const handleGenerate = () => {
        const prompt = promptText
        if (!prompt.trim()) {
            flash('提示词为空，请先选择模板、素材或填写输入', 'error')
            return
        }
        onConfirmModelCall(
            '调用模型生成？',
            `将把当前完整提示词（约 ${prompt.replace(/\s/g, '').length} 字）发送给模型，生成结果会流式写入右侧「回填结果」；不会自动写入章节、设定或记忆，仍需你确认回填。`,
            '开始生成',
            () => { void startGeneration(prompt) },
        )
    }

    const handleCopy = async () => {
        if (!promptText.trim()) {
            flash('提示词为空，请先选择模板、素材或填写输入', 'error')
            return
        }
        let copied = false
        try {
            await navigator.clipboard.writeText(promptText)
            copied = true
        } catch { /* 尝试 execCommand 回退 */ }
        if (!copied) {
            try {
                const helper = document.createElement('textarea')
                helper.value = promptText
                helper.setAttribute('readonly', '')
                helper.style.position = 'fixed'
                helper.style.opacity = '0'
                document.body.appendChild(helper)
                helper.select()
                copied = document.execCommand('copy')
                document.body.removeChild(helper)
            } catch {
                copied = false
            }
        }
        if (copied) flash(manualPrompt !== null ? '已复制手动编辑版提示词' : '已复制提示词')
        else {
            setPromptView('full')
            window.setTimeout(() => {
                const textarea = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="完整提示词"]')
                textarea?.focus()
                textarea?.select()
            }, 0)
            flash('复制失败，已切到「完整提示词」并选中文本，请按 Ctrl+C 手动复制', 'error')
        }
    }

    const handleTemplateSaved = (saved: PromptTemplate, mode: TemplateEditorMode) => {
        setTemplates(prev => mode === 'create' ? [...prev, saved] : prev.map(item => item.id === saved.id ? saved : item))
        setCurrentTemplateId(saved.id)
        setManualPrompt(null)
    }

    const deleteCurrentTemplate = async () => {
        if (!template) return
        if (!window.confirm(`删除任务模板「${template.name}」？`)) return
        try {
            await api.deletePromptTemplate(project.id, template.id)
            const remaining = templates.filter(item => item.id !== template.id)
            setTemplates(remaining)
            setCurrentTemplateId(remaining[0]?.id ?? null)
            setManualPrompt(null)
            setInputsByTemplate(prev => {
                const next = {...prev}
                delete next[template.id]
                return next
            })
            flash('任务模板已删除')
        } catch (error) {
            flash(error instanceof Error ? error.message : '删除模板失败', 'error')
        }
    }

    const restoreDefaults = async () => {
        try {
            const list = await api.restoreDefaultTemplates(project.id)
            setTemplates(list)
            setCurrentTemplateId(prev => prev && list.some(template => template.id === prev) ? prev : list[0]?.id ?? null)
            flash('已恢复缺失的默认模板')
        } catch (error) {
            flash(error instanceof Error ? error.message : '恢复默认模板失败', 'error')
        }
    }

    const rightPanel = <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <BackfillPanel projectId={project.id} project={sourceProject ?? project} template={template}
                           chapter={chapter} dirty={dirty} appBusy={busy}
                           rawOutput={rawOutput} reasoningOutput={reasoningOutput} onRawOutputChange={setRawOutput}
                           generation={generation} onStopGeneration={stopGeneration}
                           onSaveChapter={onSaveChapter} onRefreshSources={refreshSources}
                           onImported={ids => setHighlightIds(ids)}
                           onOpenDocument={() => setStudioMode('write')}/>
        </div>
    </section>

    const treePanel = <div className="flex h-full min-h-0 flex-col">
        <MaterialTree nodes={nodes} selection={selection} highlightIds={highlightIds}
                      onToggle={handleToggleNode}
                      onOpenSource={onOpenView}/>
    </div>

    const assemblePanel = <div className="flex h-full min-h-0 flex-col">
        <AssemblePanel templates={templates} template={template} nodes={nodes} chapters={effectiveChapters}
                       chapter={chapter} assembly={assembly} inputs={currentInputs}
                       promptText={promptText} manualPrompt={manualPrompt} baseChanged={baseChanged}
                       promptView={promptView} onPromptViewChange={setPromptView}
                       generating={generation.status === 'streaming'}
                       onGenerate={handleGenerate} onStopGenerate={stopGeneration}
                       onSelectTemplate={selectTemplate}
                       onCreateTemplate={() => setTemplateEditor({mode: 'create', source: null})}
                       onDuplicateTemplate={() => template && setTemplateEditor({mode: 'create', source: template})}
                       onEditTemplate={() => template && setTemplateEditor({mode: 'edit', source: template})}
                       onDeleteTemplate={() => { void deleteCurrentTemplate() }}
                       onRestoreDefaults={() => { void restoreDefaults() }}
                       onManualPromptChange={handleManualPromptChange}
                       onRegenerate={handleRegenerate}
                       onSetInput={handleSetInput}
                       onExcludeNode={handleExcludeNode}
                       onCopy={() => { void handleCopy() }}
                       onOpenDocument={() => setStudioMode('write')}/>
    </div>

    const paneButton = (key: 'materials' | 'assemble' | 'right', label: string) => (
        <button key={key} type="button" role="tab" aria-selected={mobilePane === key}
                className={cn('flex h-8 flex-1 items-center justify-center rounded-sm px-2 type-caption font-medium transition-colors',
                    mobilePane === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                onClick={() => setMobilePane(key)}>
            {label}
        </button>
    )

    const modeButton = (key: 'write' | 'assemble', label: string, Icon: typeof PenLine) => {
        const active = studioMode === key
        return <button key={key} type="button" role="tab" aria-selected={active}
                       className={cn('flex h-8 items-center gap-1.5 rounded-sm px-3 type-caption font-medium transition-colors',
                           active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                       onClick={() => setStudioMode(key)}>
            <Icon size={14}/>{label}
            {key === 'write' && dirty &&
                <span className={cn('size-1.5 rounded-full', active ? 'bg-primary-foreground' : 'bg-amber')} aria-label="有未保存修改"/>}
        </button>
    }

    const assembleContent = loading && !hydrated ? (
        <div className="wb-panel flex flex-1 items-center justify-center gap-2 p-8 type-caption text-muted-foreground">
            <LoaderCircle size={16} className="animate-spin"/>正在加载现有设定、记忆与任务模板…
        </div>
    ) : loadError && !hydrated ? (
        <div className="wb-panel flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <AlertTriangle size={20} className="text-amber"/>
            <p className="type-body text-foreground/90">加载工作台数据失败</p>
            <p className="type-caption text-muted-foreground">{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setReloadToken(value => value + 1)}>
                <RefreshCw size={14}/>重试
            </Button>
        </div>
    ) : <>
        {!wide && (
            <div role="tablist" aria-label="拼接台面板" className="flex shrink-0 gap-1 rounded-md border border-line bg-panel p-1">
                {paneButton('materials', '素材树')}
                {paneButton('assemble', '拼接台')}
                {paneButton('right', '回填')}
            </div>
        )}
        {wide ? (
            <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
                <ResizablePanel defaultSize="24%" minSize="220px" maxSize="420px" className="flex h-full min-h-0 min-w-0 flex-col">
                    {treePanel}
                </ResizablePanel>
                <ResizableHandle withHandle className="mx-2 my-2 bg-transparent after:bg-transparent"/>
                <ResizablePanel defaultSize="46%" minSize="380px" className="flex h-full min-h-0 min-w-0 flex-col">
                    {assemblePanel}
                </ResizablePanel>
                <ResizableHandle withHandle className="mx-2 my-2 bg-transparent after:bg-transparent"/>
                <ResizablePanel defaultSize="30%" minSize="320px" maxSize="540px" className="flex h-full min-h-0 min-w-0 flex-col">
                    {rightPanel}
                </ResizablePanel>
            </ResizablePanelGroup>
        ) : (
            <div className="min-h-0 flex-1 overflow-hidden">
                <div className={cn('h-full min-h-0', mobilePane !== 'materials' && 'hidden')}>{treePanel}</div>
                <div className={cn('h-full min-h-0', mobilePane !== 'assemble' && 'hidden')}>{assemblePanel}</div>
                <div className={cn('h-full min-h-0', mobilePane !== 'right' && 'hidden')}>{rightPanel}</div>
            </div>
        )}
    </>

    return <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-3">
            <div role="tablist" aria-label="工作台模式" className="flex shrink-0 gap-1 rounded-md border border-line bg-panel p-1">
                {modeButton('write', '写作', PenLine)}
                {modeButton('assemble', '提示词拼接', Layers)}
            </div>
            <span className="hidden min-w-0 truncate type-caption text-muted-foreground md:inline">
                {studioMode === 'write'
                    ? '直接编辑当前章节的章纲与正文，保存时校验修订版本。'
                    : '勾选素材、选择任务模板，拼出提示词后可直接调用模型生成或复制到网页 AI，再回填结果。'}
            </span>
        </div>

        {studioMode === 'write' ? (
            <ChapterWritingDesk chapter={chapter} busy={busy} dirty={dirty}
                                onEdit={onEditChapter} onSave={onSaveChapter}
                                onExtract={onExtract} memoryConfirmed={memoryConfirmed}/>
        ) : assembleContent}

        <TemplateEditorSheet open={!!templateEditor}
                             mode={templateEditor?.mode || 'create'}
                             projectId={project.id}
                             source={templateEditor?.source || null}
                             nodes={nodes}
                             onClose={() => setTemplateEditor(null)}
                             onSaved={handleTemplateSaved}
                             onReload={reloadTemplates}/>
    </div>
}
