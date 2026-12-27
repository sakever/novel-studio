import {Check, LoaderCircle} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

export type ProjectInfoForm = {
    title: string
    genre: string
    platform: string
    target_words: number
}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 type-body focus-visible:outline-2 focus-visible:outline-ring'

type Props = {
    open: boolean
    form: ProjectInfoForm
    busy: string
    onForm: (patch: Partial<ProjectInfoForm>) => void
    onCancel: () => void
    onSubmit: () => void
}

export default function ProjectInfoModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">PROJECT PROFILE</span>
                <DialogTitle className="font-serif">作品信息</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">作品名称</span>
                    <input autoFocus value={p.form.title} className={fieldClass}
                           onChange={e => p.onForm({title: e.target.value})}/>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">题材</span>
                        <input value={p.form.genre} className={fieldClass}
                               onChange={e => p.onForm({genre: e.target.value})}/>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">发布平台</span>
                        <input value={p.form.platform} className={fieldClass}
                               onChange={e => p.onForm({platform: e.target.value})}/>
                    </label>
                </div>
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">目标字数（可选）</span>
                    <input type="number" min={0} value={p.form.target_words} className={fieldClass}
                           onChange={e => p.onForm({target_words: Number(e.target.value)})}/>
                </label>
                <p className="type-caption text-muted-foreground">目标字数只用于工作台的「目标完成度」统计，不影响 AI 生成。</p>
            </div>
            <DialogFooter className="mt-2">
                <Button onClick={p.onSubmit} disabled={!!p.busy || !p.form.title.trim()}>
                    {p.busy ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                    {p.busy === 'project-info' ? '保存中…' : '保存作品信息'}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
