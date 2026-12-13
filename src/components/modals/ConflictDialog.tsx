import {AlertTriangle, ClipboardCopy, RefreshCw} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

export type ConflictInfo = {
    /** 冲突发生的场景说明 */
    scope: string
    /** 丢失后会消失的本地内容（可复制） */
    localText: string
    onReload: () => Promise<void> | void
}

type Props = {
    conflict: ConflictInfo | null
    onClose: () => void
}

/** 保存/批准遇 409 时替代普通报错：选择重载服务器版本，或先把本地内容复制出来。 */
export default function ConflictDialog(p: Props) {
    const conflict = p.conflict
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(conflict?.localText || '')
            return true
        } catch {
            return false
        }
    }
    return <Dialog open={!!conflict} onOpenChange={open => !open && p.onClose()}>
        <DialogContent className="sm:max-w-md" onInteractOutside={e => e.preventDefault()}>
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-serif">
                    <AlertTriangle size={17} className="text-amber"/>内容已被其他窗口修改
                </DialogTitle>
                <DialogDescription className="pt-1 leading-relaxed">
                    {conflict?.scope}。你的修改与服务器上的最新版本冲突，直接保存不会成功。可以先复制当前内容，或放弃本地修改并载入最新版本。
                </DialogDescription>
            </DialogHeader>
            <DialogFooter className="mt-2 flex-col gap-2 sm:flex-col">
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={async () => { await copy() }}>
                        <ClipboardCopy size={15}/>复制我的内容
                    </Button>
                    <Button onClick={async () => {
                        await conflict?.onReload()
                        p.onClose()
                    }}>
                        <RefreshCw size={15}/>载入最新版本
                    </Button>
                </div>
                <small className="text-xs text-muted-foreground">「载入最新版本」会丢弃本地未保存的修改。</small>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
