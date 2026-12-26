import {ClipboardPaste} from 'lucide-react'
import type {Chapter} from '@/lib/types'
import type {MaterialNode, PromptTemplate} from '@/lib/prompt-workbench/types'
import TextBackfillForm from './TextBackfillForm'
import JsonBackfillForm from './JsonBackfillForm'
import {helperClass, panelTitleClass} from './ui'

type Props = {
    projectId: string
    template: PromptTemplate | null
    chapter: Chapter | null
    nodes: MaterialNode[]
    dirty: boolean
    appBusy?: string
    onSaveChapter: (updates?: Partial<Chapter>) => Promise<Chapter | null | undefined>
    onRefreshMaterials: () => Promise<void>
    onNodeCreated?: (node: MaterialNode) => void
    onImported?: (rootIds: string[]) => void
    onOpenDocument: () => void
}

/** 回填面板内容：按模板输出模式显示文本回填或 JSON 回填。 */
export default function BackfillPanel(p: Props) {
    if (!p.template) {
        return <p className="rounded-md border border-dashed border-line p-4 type-caption text-muted-foreground">
            先在中间「拼接台」选择或新建一个任务模板，再回填生成结果。
        </p>
    }
    return <div className="space-y-4">
        <div className="space-y-1">
            <h3 className={panelTitleClass}><ClipboardPaste size={15} className="text-primary"/>回填结果</h3>
            <p className={helperClass}>
                当前任务：{p.template.name} · {p.template.output_mode === 'json' ? 'JSON 导入素材树' : '文本写入章节或素材节点'}
            </p>
        </div>
        {p.template.output_mode === 'text' ? (
            <TextBackfillForm projectId={p.projectId} template={p.template} chapter={p.chapter}
                              nodes={p.nodes} dirty={p.dirty} appBusy={p.appBusy}
                              onSaveChapter={p.onSaveChapter} onRefreshMaterials={p.onRefreshMaterials}
                              onNodeCreated={p.onNodeCreated} onOpenDocument={p.onOpenDocument}/>
        ) : (
            <JsonBackfillForm projectId={p.projectId} template={p.template} nodes={p.nodes}
                              onRefreshMaterials={p.onRefreshMaterials} onImported={p.onImported}/>
        )}
    </div>
}
