import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

export type ModelConfirmInfo = {
    title: string
    detail: string
    confirmLabel: string
    onConfirm: () => void
}

type Props = {
    request: ModelConfirmInfo | null
    onCancel: () => void
}

/** 调用模型接口前的二次确认：只有点击确认按钮后才会真正发出请求 */
export default function ModelConfirmDialog(p: Props) {
    const request = p.request
    return <Dialog open={!!request} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-md" onInteractOutside={e => e.preventDefault()}>
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">MODEL CALL</span>
                <DialogTitle className="font-serif">{request?.title}</DialogTitle>
            </DialogHeader>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{request?.detail}</p>
            <DialogFooter className="mt-2">
                <Button variant="outline" onClick={p.onCancel}>取消</Button>
                <Button onClick={() => request?.onConfirm()}>{request?.confirmLabel || '确认'}</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
