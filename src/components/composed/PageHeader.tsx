import type {ReactNode} from 'react'
import {cn} from '@/lib/utils'

type Props = {
    eyebrow: string
    title: string
    description?: ReactNode
    note?: ReactNode
    action?: ReactNode
    className?: string
}

/** 页面标题区：eyebrow + type-display 标题 + 说明，可选右侧操作与补充提示 */
export default function PageHeader({eyebrow, title, description, note, action, className}: Props) {
    return <div className={cn('mb-5', action && 'flex flex-wrap items-end justify-between gap-4', className)}>
        <div>
            <div className="wb-eyebrow mb-1.5">{eyebrow}</div>
            <h1 className="m-0 font-serif type-display">{title}</h1>
            {description && <p className="mt-1.5 max-w-2xl type-body text-muted-foreground">{description}</p>}
            {note}
        </div>
        {action}
    </div>
}
