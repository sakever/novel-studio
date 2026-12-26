import {ClipboardPaste} from 'lucide-react'
import type {Chapter, Project} from '@/lib/types'
import type {PromptTemplate} from '@/lib/prompt-workbench/types'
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
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onRefreshSources: () => Promise<void>
    onImported?: (highlightNodeIds: string[]) => void
    onOpenDocument: () => void
}

/** 回填面板内容：按模板输出模式显示文本回填或 JSON 回填；写入现有领域数据而非独立素材库。 */
export default function BackfillPanel(p: Props) {
    if (!p.template) {
        return <p className="rounded-md border border-dashed border-line p-4 type-caption text-muted-foreground">
            先在中间「拼接台」选择或新建一个任务模板，再回填生成结果。
        </p>
    }
    const jsonTargetLabel = p.template.json_target === 'character' ? '保存为人物档案' : '追加到世界观设定'
    return <div className="space-y-4">
        <div className="space-y-1">
            <h3 className={panelTitleClass}><ClipboardPaste size={15} className="text-primary"/>回填结果</h3>
            <p className={helperClass}>
                当前任务：{p.template.name} · {p.template.output_mode === 'json' ? `JSON → ${jsonTargetLabel}` : '文本 → 章节 / 世界观设定 / 写作方法库'}
            </p>
        </div>
        {p.template.output_mode === 'text' ? (
            <TextBackfillForm projectId={p.projectId} project={p.project} template={p.template}
                              chapter={p.chapter} dirty={p.dirty} appBusy={p.appBusy}
                              onSaveChapter={p.onSaveChapter} onRefreshSources={p.onRefreshSources}
                              onOpenDocument={p.onOpenDocument}/>
        ) : (
            <JsonBackfillForm projectId={p.projectId} template={p.template}
                              onRefreshSources={p.onRefreshSources} onImported={p.onImported}/>
        )}
    </div>
}
