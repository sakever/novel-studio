import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

type Props = {
    open: boolean
    reviewText: string
    onCancel: () => void
}

export default function ReviewModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">EDITORIAL REVIEW</span>
                <DialogTitle className="font-serif">章节审查报告</DialogTitle>
            </DialogHeader>
            <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-4 py-3 font-serif text-sm leading-relaxed">{p.reviewText}</pre>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="text-xs text-muted-foreground">审查意见仅供参考，最终由作者判断。</small>
                <Button onClick={p.onCancel}>关闭报告</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
