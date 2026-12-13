import {Check, LoaderCircle, WandSparkles, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 font-serif text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'

export type InputModalState = { type: 'chapter' | 'outline'; value: string }

type Props = {
    state: InputModalState | null
    busy: string
    onValue: (value: string) => void
    onCancel: () => void
    onSubmit: () => void
}

export default function InputModal(p: Props) {
    const s = p.state
    return <Dialog open={!!s} onOpenChange={open => !open && !p.busy && p.onCancel()}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">
                    {s?.type === 'chapter' ? 'NEW CHAPTER' : 'CHAPTER OUTLINE'}
                </span>
                <DialogTitle className="font-serif">{s?.type === 'chapter' ? '新建章节' : '生成章纲'}</DialogTitle>
            </DialogHeader>
            {s && <div className="space-y-4">
                {s.type === 'chapter' ? (
                    <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-muted-foreground">章节标题</span>
                        <input autoFocus value={s.value} className={fieldClass}
                               onChange={e => p.onValue(e.target.value)}
                               onKeyDown={e => e.key === 'Enter' && !p.busy && p.onSubmit()}/>
                    </label>
                ) : (
                    <>
                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-muted-foreground">本章关键剧情意图（可留空）</span>
                            <textarea autoFocus rows={4} value={s.value} className={fieldClass}
                                      onChange={e => p.onValue(e.target.value)}
                                      placeholder={'例如：主角首次踏入外门，遭遇排挤并发现丹药有猫腻。\n留空则由 AI 根据世界观与上下文自行设计。'}/>
                        </label>
                        <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 text-xs text-muted-foreground">
                            <WandSparkles size={15} className="mt-px shrink-0 text-primary"/>
                            <span>点击「开始生成」才会调用模型；取消或关闭窗口不会发出任何请求。</span>
                        </div>
                    </>
                )}
            </div>}
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="text-xs text-muted-foreground">
                    {s?.type === 'chapter' ? '标题之后可以在编辑器里随时修改。' : '先预览，采用后才会保存到章纲。'}
                </small>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={p.onCancel} disabled={!!p.busy}>
                        <X size={15}/>取消
                    </Button>
                    <Button onClick={p.onSubmit} disabled={!!p.busy}>
                        {p.busy === 'create-chapter' || p.busy === 'outline'
                            ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                        {s?.type === 'chapter' ? '创建章节' : '开始生成'}
                    </Button>
                </div>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
