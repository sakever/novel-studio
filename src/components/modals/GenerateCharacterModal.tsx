import {LoaderCircle, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 font-serif text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'

type Props = {
    open: boolean
    instruction: string
    busy: string
    onInstruction: (value: string) => void
    onCancel: () => void
    onSubmit: () => void
}

export default function GenerateCharacterModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && !p.busy && p.onCancel()}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">CHARACTER DESIGNER</span>
                <DialogTitle className="font-serif">AI 生成配角</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">一句话介绍（可留空）</span>
                    <textarea autoFocus rows={4} value={p.instruction} className={fieldClass}
                              onChange={e => p.onInstruction(e.target.value)}
                              placeholder={'例如：主角的死对头，外门第一天才，表面傲慢实则背负家族危机。\n留空则按世界观和故事简介自动设计一个对主线有价值的配角。'}/>
                </label>
                <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 text-xs text-muted-foreground">
                    <Sparkles size={15} className="mt-px shrink-0 text-primary"/>
                    <span>生成结果会先填入人物档案弹窗，你确认或修改后再保存入库。</span>
                </div>
            </div>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="text-xs text-muted-foreground">不会直接入库，保存前都可以调整。</small>
                <Button onClick={p.onSubmit} disabled={!!p.busy}>
                    {p.busy === 'generate-character' ? <LoaderCircle className="animate-spin" size={15}/> : <WandSparkles size={15}/>}生成配角
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
