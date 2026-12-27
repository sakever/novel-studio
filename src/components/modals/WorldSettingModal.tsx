import {Check, LoaderCircle} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {orderWorldSettings, WORLD_SETTING_CATEGORIES} from '@/lib/world-settings'
import type {WorldSetting, WorldSettingCategory} from '@/lib/types'

export type WorldSettingForm = {
    id: string
    category: WorldSettingCategory
    parent_id: string
    title: string
    content: string
}

export const EMPTY_WORLD_SETTING_FORM: WorldSettingForm = {
    id: '', category: 'rules', parent_id: '', title: '', content: '',
}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 type-body focus-visible:outline-2 focus-visible:outline-ring'
const proseFieldClass = fieldClass + ' min-h-56 resize-y font-serif leading-relaxed'

type Props = {
    open: boolean
    mode: 'create' | 'edit'
    form: WorldSettingForm
    settings: WorldSetting[]
    busy: string
    onForm: (patch: Partial<WorldSettingForm>) => void
    onCancel: () => void
    onSubmit: () => void
}

function descendantIds(settings: WorldSetting[], rootId: string): Set<string> {
    const result = new Set<string>()
    if (!rootId) return result
    let changed = true
    while (changed) {
        changed = false
        for (const row of settings) {
            if (!row.parent_id || result.has(row.id)) continue
            if (row.parent_id === rootId || result.has(row.parent_id)) {
                result.add(row.id)
                changed = true
            }
        }
    }
    return result
}

export default function WorldSettingModal(p: Props) {
    const excluded = descendantIds(p.settings, p.form.id)
    const sameCategory = p.settings.filter(row => row.category === p.form.category && !excluded.has(row.id) && row.id !== p.form.id)
    const parentOptions = orderWorldSettings(sameCategory)

    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">WORLD SETTING</span>
                <DialogTitle className="font-serif">{p.mode === 'edit' ? '编辑设定条目' : '新增设定条目'}</DialogTitle>
            </DialogHeader>
            <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">设定名称</span>
                    <input autoFocus value={p.form.title} className={fieldClass}
                           placeholder="例如：天文、地理、魔法师实力分级体系"
                           onChange={e => p.onForm({title: e.target.value})}/>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">所属分类</span>
                        <select value={p.form.category} className={fieldClass}
                                onChange={e => p.onForm({category: e.target.value as WorldSettingCategory, parent_id: ''})}>
                            {WORLD_SETTING_CATEGORIES.map(category => (
                                <option key={category.key} value={category.key}>{category.title}</option>
                            ))}
                        </select>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">上级节点（可选）</span>
                        <select value={p.form.parent_id} className={fieldClass}
                                onChange={e => p.onForm({parent_id: e.target.value})}>
                            <option value="">无（直接放在分类下）</option>
                            {parentOptions.map(row => (
                                <option key={row.id} value={row.id}>
                                    {'　'.repeat(row.depth)}{row.title || '未命名设定'}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">设定内容</span>
                    <textarea rows={12} value={p.form.content} className={proseFieldClass}
                              placeholder="写清规则、边界、代价、历史或可用的剧情钩子……支持 Markdown。"
                              onChange={e => p.onForm({content: e.target.value})}/>
                </label>
                <p className="type-caption text-muted-foreground">
                    条目保存后会进入提示词拼接的素材树；在详情页可以继续为它添加下级节点。
                </p>
            </div>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="type-caption text-muted-foreground">设定以结构化条目保存到本地数据库。</small>
                <Button onClick={p.onSubmit} disabled={!!p.busy || !p.form.title.trim()}>
                    {p.busy ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                    {p.busy === 'save' ? '保存中…' : '保存设定'}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
