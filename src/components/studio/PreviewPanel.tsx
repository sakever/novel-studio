import {useState} from 'react'
import {AlertTriangle} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel,
    AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
    AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import type {Chapter, Preview} from '@/lib/types'
import OutlineFields from './OutlineFields'

type Props = {
    preview: Preview;
    busy: string;
    dirty: boolean;
    confirmed: boolean;
    chapter: Chapter;
    completeOutline: boolean;
    onPreview: (preview: Preview | null) => void;
    onAdopt: () => void;
    onStop: () => void;
}

/** 采用按钮为何禁用 / 可用时的快捷键提示。 */
function adoptReason(p: Props): {enabled: boolean; reason: string} {
    if (p.busy && p.busy !== 'draft') return {enabled: false, reason: '有操作正在进行'}
    if (p.busy === 'draft') return {enabled: false, reason: '正文还在生成中'}
    if (p.dirty) return {enabled: false, reason: '原稿有未保存修改，先保存或放弃修改后才能采用'}
    if (p.preview.revision !== p.chapter.updated_at)
        return {enabled: false, reason: '原稿在生成后有变动，预览已过期；丢弃预览后重新生成'}
    if (p.preview.field === 'body' && !p.preview.text.trim())
        return {enabled: false, reason: '生成的正文是空的'}
    return {enabled: true, reason: '采用并保存到章节 (Ctrl+Enter)'}
}

export default function PreviewPanel(p: Props) {
    const {preview} = p
    const streaming = p.busy === 'draft'
    const adopt = adoptReason(p)
    const discardButton = (children: React.ReactNode, onConfirm: () => void) => (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={!!p.busy}>{children}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="flex items-center gap-2">
                        <AlertTriangle size={16} className="text-amber"/>丢弃生成预览？
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        预览不会自动保存，丢弃后内容只能靠剪贴板找回。原稿不会被覆盖。
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={onConfirm}>丢弃预览</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
    return <section aria-label="生成预览"
                   className="border-b border-amber/30 bg-amber/[0.06] px-5 py-4">
        <div className="mx-auto max-w-[46em] space-y-3">
            <h3 role="status" className="flex items-center gap-1.5 font-serif type-body font-medium text-amber">
                <span className="size-1.5 rounded-full bg-amber"/>{preview.label}
            </h3>
            {preview.outline ? (
                <fieldset disabled={!!p.busy}>
                    <OutlineFields outline={preview.outline}
                                   onChange={value => p.onPreview({...preview, outline: value})}/>
                </fieldset>
            ) : (
                <textarea aria-label="正文预览"
                          className="min-h-60 w-full resize-y rounded-md border border-line bg-panel px-3.5 py-3 font-serif type-reading focus-visible:outline-2 focus-visible:outline-ring"
                          value={preview.text}
                          readOnly={streaming || !preview.revision}
                          onChange={e => p.onPreview({...preview, text: e.target.value})}/>
            )}
            <div className="flex flex-wrap items-center gap-2">
                {streaming ? (
                    <Button variant="outline" size="sm" onClick={p.onStop}>停止生成</Button>
                ) : (
                    <>
                        {discardButton('丢弃预览', () => p.onPreview(null))}
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span tabIndex={0}>
                                    <Button size="sm" onClick={p.onAdopt} disabled={!adopt.enabled}
                                            title={undefined}>采用并保存</Button>
                                </span>
                            </TooltipTrigger>
                            <TooltipContent side="bottom">{adopt.reason}</TooltipContent>
                        </Tooltip>
                    </>
                )}
                {p.dirty && <small className="type-caption text-muted-foreground">原稿有未保存修改，预览无法采用。可以复制预览内容。</small>}
            </div>
        </div>
    </section>
}
