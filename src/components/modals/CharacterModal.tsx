import {Check, LoaderCircle} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import StateRowsEditor from '@/components/characters/StateRowsEditor'
import type {StateRow} from '@/lib/types'

export type CharacterForm = {
    id: string;
    name: string;
    role: string;
    profile: string;
    status: string;
    state_rows: StateRow[];
    effective_chapter: string
}

export const EMPTY_CHARACTER_FORM: CharacterForm = {
    id: '', name: '', role: '主角', profile: '', status: 'alive', state_rows: [], effective_chapter: ''
}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'
const proseFieldClass = fieldClass + ' font-serif'

type Props = {
    open: boolean
    form: CharacterForm
    busy: string
    onForm: (patch: Partial<CharacterForm>) => void
    onCancel: () => void
    onSubmit: () => void
}

export default function CharacterModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
                <span className="text-[11px] tracking-widest text-muted-foreground">CHARACTER DOSSIER</span>
                <DialogTitle className="font-serif">{p.form.id ? '编辑人物' : '新增人物'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">人物姓名</span>
                    <input autoFocus value={p.form.name} className={fieldClass} onChange={e => p.onForm({name: e.target.value})}
                           placeholder="人物正式姓名"/>
                </label>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">角色定位</span>
                    <input value={p.form.role} className={fieldClass} onChange={e => p.onForm({role: e.target.value})}/>
                </label>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">人物简介</span>
                    <textarea rows={4} value={p.form.profile} className={proseFieldClass}
                              onChange={e => p.onForm({profile: e.target.value})}
                              placeholder="外在特征、性格、目标、秘密、与主角的关系……"/>
                </label>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">生死状态</span>
                    <select value={p.form.status} className={fieldClass} onChange={e => p.onForm({status: e.target.value})}>
                        <option value="alive">存活</option>
                        <option value="dead">死亡</option>
                        <option value="unknown">未知</option>
                    </select>
                    <small className="block text-xs text-muted-foreground">
                        人物是否在世；批准的记忆提案检测到死亡事件时会自动同步为「死亡」。
                    </small>
                </label>
                <div className="space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">当前状态</span>
                    <StateRowsEditor rows={p.form.state_rows} onChange={rows => p.onForm({state_rows: rows})}/>
                    <small className="block text-xs text-muted-foreground">
                        状态标签会注入 AI 写作上下文并显示在人物卡片上；记忆提案批准后也会自动更新。平时可以只靠记忆提案维护。
                    </small>
                </div>
                {p.form.id &&
                    <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-muted-foreground">状态生效章节（可选）</span>
                        <input type="number" min={0} value={p.form.effective_chapter} className={fieldClass}
                               onChange={e => p.onForm({effective_chapter: e.target.value})}
                               placeholder="例如 32；留空按人工修订记录"/>
                    </label>}
            </div>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="text-xs text-muted-foreground">人物状态字段变更会写入历史记录。</small>
                <Button onClick={p.onSubmit} disabled={!!p.busy}>
                    {p.busy === 'character' ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}保存档案
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
