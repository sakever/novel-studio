'use client'

import {useState} from 'react'
import {Check, Copy} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

type Props = {
    open: boolean
    model: string
    system: string
    user: string
    onCancel: () => void
}

export default function PromptModal(p: Props) {
    const [copied, setCopied] = useState<'' | 'system' | 'user' | 'all'>('')
    const copy = async (text: string, key: 'system' | 'user' | 'all') => {
        await navigator.clipboard.writeText(text)
        setCopied(key)
        window.setTimeout(() => setCopied(''), 1500)
    }
    const full = `【system】\n${p.system}\n\n【user】\n${p.user}`
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">DRAFT PROMPT</span>
                <DialogTitle className="font-serif">正文生成入参预览</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>模型：{p.model}</span>
                    <Button variant="outline" size="sm" onClick={() => copy(full, 'all')}>
                        {copied === 'all' ? <Check size={14}/> : <Copy size={14}/>}
                        {copied === 'all' ? '已复制' : '复制全部'}
                    </Button>
                </div>
                <div>
                    <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">System</span>
                        <Button variant="ghost" size="sm" onClick={() => copy(p.system, 'system')}>
                            {copied === 'system' ? <Check size={14}/> : <Copy size={14}/>}
                            {copied === 'system' ? '已复制' : '复制'}
                        </Button>
                    </div>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-3 py-2 text-xs leading-relaxed">{p.system}</pre>
                </div>
                <div>
                    <div className="mb-1 flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">User</span>
                        <Button variant="ghost" size="sm" onClick={() => copy(p.user, 'user')}>
                            {copied === 'user' ? <Check size={14}/> : <Copy size={14}/>}
                            {copied === 'user' ? '已复制' : '复制'}
                        </Button>
                    </div>
                    <pre className="max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-3 py-2 font-serif text-sm leading-relaxed">{p.user}</pre>
                </div>
            </div>
            <DialogFooter className="flex-col items-start gap-2 sm:flex-col">
                <small className="text-xs text-muted-foreground">不必配置 API：点击「复制全部」，粘贴到任意网页版 AI 对话框即可按完整上下文生成正文，再把结果贴回编辑器。</small>
                <Button onClick={p.onCancel}>关闭</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
