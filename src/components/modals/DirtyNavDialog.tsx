import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

type Props = {
    open: boolean
    dirty: boolean
    busy: boolean
    onStay: () => void
    onDiscard: () => void
    onSaveAndLeave: () => void
}

/** 离开未保存章节/设定前的三选一确认：留下 / 放弃并离开 / 保存并离开 */
export default function DirtyNavDialog(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onStay()}>
        <DialogContent className="sm:max-w-md" onInteractOutside={e => e.preventDefault()}>
            <DialogHeader>
                <DialogTitle className="font-serif">{p.dirty ? '保存当前修改？' : '离开当前页面？'}</DialogTitle>
            </DialogHeader>
            <p className="type-body text-muted-foreground">
                离开前可以保存当前修改，或放弃修改后离开。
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
