import {Plus, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import type {StateRow} from '@/lib/types'

const rowClass = 'min-w-0 flex-1 rounded-md border border-input bg-panel-raised px-2.5 py-1.5 type-body focus-visible:outline-2 focus-visible:outline-ring'

/** 人物/实体当前状态的键值编辑器 */
export default function StateRowsEditor({rows, onChange}: { rows: StateRow[]; onChange: (rows: StateRow[]) => void }) {
    return <div className="space-y-2">
        {rows.length === 0 &&
            <div className="rounded-md border border-dashed border-line px-3 py-2.5 type-caption text-muted-foreground">
                暂无状态项，点击下方按钮添加，例如「修为境界 / 筑基初期」。
            </div>}
        {rows.map((row, i) => (
            <div key={i} className="flex items-center gap-2">
                <input className={rowClass} value={row.key}
                       onChange={e => onChange(rows.map((x, j) => j === i ? {...x, key: e.target.value} : x))}
                       placeholder="标签，如 修为境界" aria-label="状态标签"/>
                <input className={rowClass} value={row.value}
                       onChange={e => onChange(rows.map((x, j) => j === i ? {...x, value: e.target.value} : x))}
                       placeholder="值，如 筑基初期" aria-label="状态值"/>
                <Button variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground" type="button"
                        title="删除这一项" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                    <X size={14}/>
                </Button>
            </div>
        ))}
        <Button variant="outline" size="sm" type="button" onClick={() => onChange([...rows, {key: '', value: ''}])}>
            <Plus size={14}/>添加一项状态
        </Button>
    </div>
}
