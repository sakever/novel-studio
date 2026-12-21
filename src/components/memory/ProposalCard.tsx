import {AlertTriangle, Check} from 'lucide-react'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel,
    AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import type {Chapter, Project, Proposal} from '@/lib/types'

type Props = {
    proposal: Proposal
    chapters: Chapter[]
    project: Project | null
    busy: string
    dirty: boolean
    replacesConfirmed?: boolean
    onApprove: (id: string) => void
    onReject: (id: string) => void
}

/** 记忆提案卡片：摘要 + 各类变化明细 + 批准/丢弃（丢弃需确认） */
export default function ProposalCard(p: Props) {
    const {payload, is_demo} = p.proposal
    const {events, character_changes, entity_changes, knowledge_changes, foreshadowings, uncertainties} = payload
    const stateChange = (e: any) => {
        const parts: string[] = []
        if (e.profile) parts.push(`档案：${e.profile}`)
        if (e.after || e.before || !e.profile) {
            parts.push(`${e.change_type || e.field || '状态'}：${e.before || '未记录'} → ${e.after || '未说明'}`)
        }
        return `${e.name} · ${parts.join('；')}`
    }
    const sections: [string, string[] | undefined][] = [
        ['事件', events?.map((e: any) => e.description)],
        ['人物变化', character_changes?.map(stateChange)],
        ['实体变化', entity_changes?.map(stateChange)],
        ['人物认知', knowledge_changes?.map((e: any) => `${e.character_name} 得知 ${e.fact}（${e.source || '来源未记录'}）`)],
        ['伏笔', foreshadowings?.map((e: any) => `${e.label} · ${e.description}（${e.status}）`)],
        ['待核对', uncertainties],
    ]
    const number = p.chapters.find(c => c.id === p.proposal.chapter_id)?.number ?? '—'
    const approveDisabled = !!p.busy || p.dirty || (is_demo && !p.project?.is_demo)
    return <article className="space-y-3 rounded-lg border border-moss/25 border-l-2 border-l-moss bg-panel p-5 type-body">
        <div className="flex items-center gap-2">
            <h3 className="font-serif type-heading">第 {number} 章 · 待确认记忆</h3>
            {is_demo && !p.project?.is_demo && <Badge variant="outline" className="type-caption text-amber">演示提案</Badge>}
        </div>
        <p className="font-serif text-foreground/90">{payload.summary}</p>
        {sections.map(([title, items]) => items?.length ? (
            <div key={title} className="space-y-1">
                <b className="type-caption font-medium text-muted-foreground">{title}</b>
                <ul className="list-disc space-y-0.5 pl-5 text-foreground/85">
                    {items.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
            </div>
        ) : null)}
        {p.replacesConfirmed &&
            <p className="rounded-md border border-amber/30 bg-amber/10 px-2.5 py-1.5 type-caption text-amber">
                本章已有已确认记忆。确认后将以本提案替换本章原先确认的摘要、事件、人物/实体状态与伏笔。
            </p>}
        {is_demo && !p.project?.is_demo &&
            <p className="type-caption text-muted-foreground">配置模型并重新提取后，才能确认这章的记忆。</p>}
        <div className="flex items-center gap-2 pt-1">
            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" disabled={!!p.busy}>丢弃提案</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle size={16} className="text-danger"/>丢弃这条提案？
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            丢弃后这份摘要与变化明细不会再出现在待审核列表，也不入库。需要时可以对同一章重新提取记忆。
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => p.onReject(p.proposal.id)}>丢弃提案</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Button size="sm" onClick={() => p.onApprove(p.proposal.id)} disabled={approveDisabled} title={approveDisabled ? '先保存或放弃当前章节的修改' : undefined}>
                <Check size={15}/>确认并写入记忆
            </Button>
        </div>
    </article>
}
