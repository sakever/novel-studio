import {Plus, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import type {Outline} from '@/lib/types'

const areaClass = 'w-full rounded-md border border-input bg-panel px-3 py-2 type-body outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'

const cardClass = 'rounded-md border border-line bg-panel-raised/60 px-4 py-3.5'

/** 章纲结构化编辑：目标 / 2–4 个情节节点 / 章末承接（编号节点卡） */
export default function OutlineFields({outline, onChange}: { outline: Outline; onChange: (outline: Outline) => void }) {
    const size = Array.from([outline.goal, ...outline.beats, outline.ending].join('').replace(/\s/g, '')).length
    return <div className="space-y-4">
        <label className={`block space-y-2 ${cardClass}`}>
            <span className="flex items-center gap-2 type-caption font-semibold text-foreground/80">
                <span className="grid size-6 place-items-center rounded-xs bg-primary/12 font-serif type-caption font-semibold text-primary">目</span>
                本章目标
            </span>
            <textarea rows={2} value={outline.goal} className={areaClass}
                      onChange={e => onChange({...outline, goal: e.target.value})}/>
        </label>
        {outline.beats.map((beat, i) => (
            <label key={i} className={`block space-y-2 ${cardClass}`}>
                <span className="flex items-center gap-2 type-caption font-semibold text-foreground/80">
                    <span className="grid size-6 place-items-center rounded-xs bg-primary/12 font-serif type-caption font-semibold text-primary">{i + 1}</span>
                    情节节点 {i + 1}
                </span>
                <textarea rows={2} value={beat} className={areaClass}
                          onChange={e => onChange({...outline, beats: outline.beats.map((b, j) => i === j ? e.target.value : b)})}/>
            </label>
        ))}
        <div className="flex gap-2">
            {outline.beats.length < 4 &&
                <Button variant="outline" size="sm" type="button" onClick={() => onChange({...outline, beats: [...outline.beats, '']})}>
                    <Plus size={14}/>加一个节点
                </Button>}
            {outline.beats.length > 2 &&
                <Button variant="outline" size="sm" type="button" onClick={() => onChange({...outline, beats: outline.beats.slice(0, -1)})}>
                    <X size={14}/>移除末项
                </Button>}
        </div>
        <label className={`block space-y-2 ${cardClass}`}>
            <span className="flex items-center gap-2 type-caption font-semibold text-foreground/80">
                <span className="grid size-6 place-items-center rounded-xs bg-primary/12 font-serif type-caption font-semibold text-primary">尾</span>
                章末承接
            </span>
            <textarea rows={2} value={outline.ending} className={areaClass}
                      onChange={e => onChange({...outline, ending: e.target.value})}/>
        </label>
        <small className="block type-caption text-muted-foreground">{size} 字，建议 120–200 字</small>
    </div>
}
