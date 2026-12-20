import {Check, LoaderCircle} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import StateRowsEditor from '@/components/characters/StateRowsEditor'
import type {StateRow} from '@/lib/types'

export type EntityForm = {
    id: string;
    entity_type: string;
    name: string;
    profile: string;
    status: string;
    state_rows: StateRow[];
    effective_chapter: string
}

export const EMPTY_ENTITY_FORM: EntityForm = {
    id: '', entity_type: 'item', name: '', profile: '', status: 'active', state_rows: [], effective_chapter: ''
}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 type-body focus-visible:outline-2 focus-visible:outline-ring'
const proseFieldClass = fieldClass + ' font-serif'

type Props = {
    open: boolean
    form: EntityForm
    busy: string
    onForm: (patch: Partial<EntityForm>) => void
    onCancel: () => void
    onSubmit: () => void
}

export default function EntityModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">ENTITY DOSSIER</span>
                <DialogTitle className="font-serif">{p.form.id ? '编辑实体' : '新增实体'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">实体名称</span>
                    <input autoFocus value={p.form.name} className={fieldClass} onChange={e => p.onForm({name: e.target.value})}
                           placeholder="物品、地点、势力、功法等"/>
                </label>
                <div className="grid grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">实体类型</span>
                        <select value={p.form.entity_type} className={fieldClass}
                                onChange={e => p.onForm({entity_type: e.target.value})}>
                            <option value="item">物品</option>
                            <option value="location">地点</option>
                            <option value="faction">势力</option>
                            <option value="skill">技能 / 功法</option>
                            <option value="other">其他</option>
                        </select>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">状态</span>
                        <select value={p.form.status} className={fieldClass} onChange={e => p.onForm({status: e.target.value})}>
                            <option value="active">有效</option>
                            <option value="inactive">停用</option>
                            <option value="destroyed">已毁</option>
                            <option value="unknown">未知</option>
                        </select>
                    </label>
                </div>
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">档案描述</span>
                    <textarea rows={4} value={p.form.profile} className={proseFieldClass}
                              onChange={e => p.onForm({profile: e.target.value})}
                              placeholder="来历、用途、能力、限制、外观、所属……"/>
                </label>
                <div className="space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">当前状态</span>
                    <StateRowsEditor rows={p.form.state_rows} onChange={rows => p.onForm({state_rows: rows})}/>
                    <small className="block type-caption text-muted-foreground">
                        如 归属 / 品相 / 下落。会注入 AI 写作上下文；记忆提案批准后自动更新。
                    </small>
                </div>
                {p.form.id &&
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">状态生效章节（可选）</span>
                        <input type="number" min={0} value={p.form.effective_chapter} className={fieldClass}
                               onChange={e => p.onForm({effective_chapter: e.target.value})}
                               placeholder="例如 32；留空按人工修订记录"/>
                    </label>}
            </div>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="type-caption text-muted-foreground">状态变更会写入历史记录。</small>
                <Button onClick={p.onSubmit} disabled={!!p.busy}>
                    {p.busy === 'entity' ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}保存实体
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
