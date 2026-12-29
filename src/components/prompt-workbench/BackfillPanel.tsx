import {AlertTriangle, Check, ClipboardPaste, LoaderCircle, Square} from 'lucide-react'
import {Button} from '@/components/ui/button'
import type {Chapter, Project} from '@/lib/types'
import type {GenerationState, PromptTemplate} from '@/lib/prompt-workbench/types'
import TextBackfillForm from './TextBackfillForm'
import JsonBackfillForm from './JsonBackfillForm'
import {helperClass, panelTitleClass} from './ui'

type Props = {
    projectId: string
    project: Project
    template: PromptTemplate | null
    chapter: Chapter | null
    dirty: boolean
    appBusy?: string
    rawOutput: string
    onRawOutputChange: (value: string) => void
    generation: GenerationState
    onStopGeneration: () => void
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onRefreshSources: () => Promise<void>
    onImported?: (highlightNodeIds: string[]) => void
    onOpenDocument: () => void
}

function GenerationBanner({generation, onStop}: {generation: GenerationState; onStop: () => void}) {
    if (generation.status === 'idle') return null
    if (generation.status === 'streaming') {
        return <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/[0.06] px-3 py-2 type-caption text-primary">
            <span className="flex items-center gap-1.5">
                <LoaderCircle size={14} className="animate-spin"/>正在调用模型生成，内容会实时写入下方输出区…
            </span>
            <Button type="button" variant="outline" size="xs" onClick={onStop}>
                <Square size={11}/>停止生成
            </Button>
        </div>
    }
    if (generation.status === 'stopped') {
        return <div role="status" className="flex items-center gap-1.5 rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">
            <AlertTriangle size={14}/>已停止生成，已保留已生成内容，可继续编辑后再回填。
        </div>
    }
    if (generation.status === 'error') {
        return <div role="alert" className="flex items-start gap-1.5 rounded-md border border-destructive/40 bg-destructive/[0.06] px-3 py-2 type-caption text-destructive">
            <AlertTriangle size={14} className="mt-0.5 shrink-0"/>{generation.message}
        </div>
    }
    if (generation.isDemo) {
        return <div role="status" className="flex items-start gap-1.5 rounded-md border border-amber/30 bg-amber/[0.08] px-3 py-2 type-caption text-amber">
            <AlertTriangle size={14} className="mt-0.5 shrink-0"/>演示模式：未发起真实模型调用（当前是演示项目或未配置模型 API）。
        </div>
    }
    return <div role="status" className="flex items-start gap-1.5 rounded-md border border-moss/30 bg-moss/[0.08] px-3 py-2 type-caption text-moss">
        <Check size={14} className="mt-0.5 shrink-0"/>
        模型生成完成{generation.model ? `（${generation.model}）` : ''}，请检查后回填。
    </div>
}

/** 回填面板内容：按模板输出模式显示文本回填或 JSON 回填；写入现有领域数据而非独立素材库。 */
export default function BackfillPanel(p: Props) {
    if (!p.template) {
        return <p className="rounded-md border border-dashed border-line p-4 type-caption text-muted-foreground">
            先在中间「拼接台」选择或新建一个任务模板，再回填生成结果。
        </p>
    }
    const jsonTargetLabel = p.template.json_target === 'character' ? '保存为人物档案' : '追加到世界观设定'
    const generating = p.generation.status === 'streaming'
    return <div className="space-y-4">
        <div className="space-y-1">
            <h3 className={panelTitleClass}><ClipboardPaste size={15} className="text-primary"/>回填结果</h3>
            <p className={helperClass}>
                当前任务：{p.template.name} · {p.template.output_mode === 'json' ? `JSON → ${jsonTargetLabel}` : '文本 → 章节 / 世界观设定 / 写作方法库'}
            </p>
        </div>
        <GenerationBanner generation={p.generation} onStop={p.onStopGeneration}/>
        {p.template.output_mode === 'text' ? (
            <TextBackfillForm projectId={p.projectId} project={p.project} template={p.template}
                              chapter={p.chapter} dirty={p.dirty} appBusy={p.appBusy}
                              rawOutput={p.rawOutput} onRawOutputChange={p.onRawOutputChange} generating={generating}
                              onSaveChapter={p.onSaveChapter} onRefreshSources={p.onRefreshSources}
                              onOpenDocument={p.onOpenDocument}/>
        ) : (
            <JsonBackfillForm projectId={p.projectId} template={p.template}
                              rawOutput={p.rawOutput} onRawOutputChange={p.onRawOutputChange} generating={generating}
                              onRefreshSources={p.onRefreshSources} onImported={p.onImported}/>
        )}
    </div>
}
