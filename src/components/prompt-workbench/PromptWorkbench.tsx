import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {AlertTriangle, ClipboardPaste, FileText, LoaderCircle, RefreshCw} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/components/ui/resizable'
import {api} from '@/lib/api'
import {flash} from '@/lib/toast'
import {useMediaQuery} from '@/hooks/useMediaQuery'
import type {Chapter, Project} from '@/lib/types'
import type {InputRuntime, MaterialNode, PromptTemplate, SelectionMap} from '@/lib/prompt-workbench/types'
import {buildPrompt} from '@/lib/prompt-workbench/assembly'
import {getDescendantIds, pruneSelection, toggleSelection} from '@/lib/prompt-workbench/selection'
import MaterialTree from './MaterialTree'
import MaterialNodeModal, {type MaterialModalState} from './MaterialNodeModal'
import AssemblePanel from './AssemblePanel'
import TemplateEditorSheet, {type TemplateEditorMode} from './TemplateEditorSheet'
import BackfillPanel from './BackfillPanel'
import ChapterDocumentEditor from './ChapterDocumentEditor'
import {cn} from '@/lib/utils'

type Props = {
    project: Project
    chapters: Chapter[]
    chapter: Chapter | null
    busy: string
    dirty: boolean
    onEditChapter: (patch: Partial<Chapter>) => void
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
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

/** 提示词拼接工作台：素材树 + 任务模板组装 + 文本/JSON 回填 + 章节文档编辑。 */
export default function PromptWorkbench({project, chapters, chapter, busy, dirty, onEditChapter, onSaveChapter}: Props) {
    const [nodes, setNodes] = useState<MaterialNode[]>([])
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
    const [rightTab, setRightTab] = useState<'backfill' | 'document'>('backfill')
    const [mobilePane, setMobilePane] = useState<'materials' | 'assemble' | 'right'>('assemble')
    const [materialModal, setMaterialModal] = useState<MaterialModalState | null>(null)
    const [templateEditor, setTemplateEditor] = useState<{mode: TemplateEditorMode; source: PromptTemplate | null} | null>(null)
    const [highlightIds, setHighlightIds] = useState<string[]>([])
    const wide = useMediaQuery('(min-width: 1280px)')
    const lastDerivedRef = useRef('')

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        setLoadError('')
        Promise.all([api.listMaterials(project.id), api.listPromptTemplates(project.id)])
            .then(([loadedNodes, loadedTemplates]) => {
                if (cancelled) return
                setNodes(loadedNodes)
                setTemplates(loadedTemplates)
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

    const refreshMaterials = useCallback(async () => {
        const list = await api.listMaterials(project.id)
        setNodes(list)
        setSelection(prev => pruneSelection(list, prev))
    }, [project.id])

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

    const handleNodeSaved = (node: MaterialNode, mode: 'create' | 'edit') => {
        setNodes(prev => mode === 'create' ? [...prev, node] : prev.map(item => item.id === node.id ? node : item))
        setHighlightIds([node.id])
    }

    const handleNodeDeleted = (nodeId: string) => {
        const removed = new Set([nodeId, ...getDescendantIds(nodes, nodeId)])
        setNodes(prev => prev.filter(node => !removed.has(node.id)))
        setSelection(prev => {
            const next = {...prev}
            for (const id of removed) delete next[id]
            return next
        })
        setHighlightIds([])
    }

    const handleNodeCreatedFromBackfill = (node: MaterialNode) => {
        setHighlightIds([node.id])
    }

    const rightPanel = <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
        <div role="tablist" aria-label="回填与文档" className="flex shrink-0 border-b border-line px-2">
            {([
                ['backfill', '回填', ClipboardPaste],
                ['document', '文档', FileText],
            ] as const).map(([key, label, Icon]) => {
                const active = rightTab === key
                return <button key={key} type="button" role="tab" aria-selected={active}
                               className={cn('relative flex h-10 flex-1 items-center justify-center gap-1.5 px-2 type-caption font-medium transition-colors',
                                   active ? 'text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-primary'
                                       : 'text-muted-foreground hover:text-foreground')}
                               onClick={() => setRightTab(key)}>
                    <Icon size={14}/>{label}
                    {key === 'document' && dirty && <span className="size-1.5 rounded-full bg-amber" aria-label="有未保存修改"/>}
                </button>
            })}
        </div>
        <div className={cn('min-h-0 flex-1 overflow-y-auto p-3', rightTab !== 'backfill' && 'hidden')}>
            <BackfillPanel projectId={project.id} template={template} chapter={chapter} nodes={nodes}
                           dirty={dirty} appBusy={busy}
                           onSaveChapter={onSaveChapter} onRefreshMaterials={refreshMaterials}
                           onNodeCreated={handleNodeCreatedFromBackfill}
                           onImported={rootIds => setHighlightIds(rootIds)}
                           onOpenDocument={() => setRightTab('document')}/>
        </div>
        <div className={cn('min-h-0 flex-1 overflow-hidden', rightTab !== 'document' && 'hidden')}>
            <ChapterDocumentEditor chapter={chapter} busy={busy} dirty={dirty}
                                   onEdit={onEditChapter} onSave={onSaveChapter}/>
        </div>
    </section>

    const treePanel = <div className="flex h-full min-h-0 flex-col">
        <MaterialTree nodes={nodes} selection={selection} highlightIds={highlightIds}
                      onToggle={handleToggleNode} onCreate={parentId => setMaterialModal({mode: 'create', parentId})}
                      onEdit={node => setMaterialModal({mode: 'edit', nodeId: node.id})}/>
    </div>

    const assemblePanel = <div className="flex h-full min-h-0 flex-col">
        <AssemblePanel templates={templates} template={template} nodes={nodes} chapters={effectiveChapters}
                       chapter={chapter} assembly={assembly} inputs={currentInputs}
                       promptText={promptText} manualPrompt={manualPrompt} baseChanged={baseChanged}
                       promptView={promptView} onPromptViewChange={setPromptView}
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
                       onOpenDocument={() => setRightTab('document')}/>
    </div>

    const paneButton = (key: 'materials' | 'assemble' | 'right', label: string) => (
        <button key={key} type="button" role="tab" aria-selected={mobilePane === key}
                className={cn('flex h-8 flex-1 items-center justify-center rounded-sm px-2 type-caption font-medium transition-colors',
                    mobilePane === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                onClick={() => setMobilePane(key)}>
            {label}
        </button>
    )

    return <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
        {!wide && (
            <div role="tablist" aria-label="工作台面板" className="flex shrink-0 gap-1 rounded-md border border-line bg-panel p-1">
                {paneButton('materials', '素材树')}
                {paneButton('assemble', '拼接台')}
                {paneButton('right', '回填 · 文档')}
            </div>
        )}

        {loading && !hydrated ? (
            <div className="wb-panel flex flex-1 items-center justify-center gap-2 p-8 type-caption text-muted-foreground">
                <LoaderCircle size={16} className="animate-spin"/>正在加载素材树与任务模板…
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
        ) : wide ? (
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

        <MaterialNodeModal open={!!materialModal} projectId={project.id} nodes={nodes} state={materialModal}
                           onStateChange={setMaterialModal}
                           onClose={() => setMaterialModal(null)}
                           onSaved={handleNodeSaved}
                           onDeleted={handleNodeDeleted}
                           onReload={refreshMaterials}/>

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
