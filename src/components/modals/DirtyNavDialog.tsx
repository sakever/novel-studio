import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

type Props = {
    open: boolean
    dirty: boolean
    hasPreview: boolean
    busy: boolean
    onStay: () => void
    onDiscard: () => void
    onSaveAndLeave: () => void
}

/** 离开当前章节/预览前的三选一确认：留下 / 放弃并离开 / 保存并离开 */
export default function DirtyNavDialog(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onStay()}>
        <DialogContent className="sm:max-w-md" onInteractOutside={e => e.preventDefault()}>
            <DialogHeader>
                <DialogTitle className="font-serif">{p.dirty ? '保存当前章？' : '离开当前预览？'}</DialogTitle>
            </DialogHeader>
            <p className="type-body text-muted-foreground">
                {p.hasPreview ? '离开后会清除生成预览。' : '保存后可继续编辑。'}
            </p>
            <DialogFooter className="mt-2 flex-col gap-2 sm:flex-col">
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={p.onStay} disabled={p.busy}>留在此处</Button>
                    <Button variant="outline" onClick={p.onDiscard} disabled={p.busy}>放弃并离开</Button>
                    {p.dirty &&
                        <Button onClick={p.onSaveAndLeave} disabled={p.busy}>保存并离开</Button>}
                </div>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
