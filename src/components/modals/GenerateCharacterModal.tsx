import {useEffect, useState} from 'react'
import {AlertCircle, ArrowLeft, Check, LoaderCircle, Search, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import StateRowsEditor from '@/components/characters/StateRowsEditor'
import {cn, rowsFromState, stateFromRows} from '@/lib/utils'
import type {GeneratedCharacter, GeneratedCharactersResult, SearchResultKind, StateRow} from '@/lib/types'

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 type-body focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50'
const proseFieldClass = fieldClass + ' font-serif'

const HIT_KIND_LABEL: Record<SearchResultKind, string> = {
    chapter: '章节',
    event: '事件',
    knowledge: '人物认知',
    foreshadowing: '伏笔',
    character: '人物',
    entity: '实体',
}

type DraftCharacter = GeneratedCharacter & { selected: boolean; state_rows: StateRow[] }

type Props = {
    open: boolean
    query: string
    instruction: string
    preview: GeneratedCharactersResult | null
    busy: string
    onQuery: (value: string) => void
    onInstruction: (value: string) => void
    onCancel: () => void
    onSubmit: () => void
    onReset: () => void
    onSave: (characters: GeneratedCharacter[]) => void
}

export default function GenerateCharacterModal(p: Props) {
    const generating = p.busy === 'generate-character'
    const saving = p.busy === 'save-generated-characters'
    const [drafts, setDrafts] = useState<DraftCharacter[]>([])

    useEffect(() => {
        if (!p.preview) {
            setDrafts([])
            return
        }
        setDrafts(p.preview.characters.map(character => ({
            ...character,
            selected: true,
            state_rows: rowsFromState(character.current_state),
        })))
    }, [p.preview])

    const patchDraft = (index: number, patch: Partial<DraftCharacter>) =>
        setDrafts(prev => prev.map((item, i) => i === index ? {...item, ...patch} : item))

    const selected = drafts.filter(item => item.selected)
    const canSave = selected.length > 0 && selected.every(item => item.name.trim())
    const hits = p.preview?.search_matches || []
    const keyword = p.query.trim() || p.instruction.trim()
    const conflicts = p.preview?.conflicts || []

    const save = () => {
        if (!canSave) return
        p.onSave(selected.map(item => ({
            name: item.name.trim(),
            role: item.role.trim(),
            profile: item.profile.trim(),
            aliases: item.aliases,
            status: item.status,
            current_state: stateFromRows(item.state_rows),
        })))
    }

    return <Dialog open={p.open} onOpenChange={open => !open && !p.busy && p.onCancel()}>
        <DialogContent className={cn('border-line bg-panel', drafts.length > 0 ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">
                    {drafts.length > 0 ? 'CHARACTER CANDIDATES' : 'CHARACTER GENERATOR'}
                </span>
                <DialogTitle className="font-serif type-title">
                    {drafts.length > 0 ? '人物候选预览' : 'AI 生成人物'}
                </DialogTitle>
            </DialogHeader>

            {!p.preview && <>
                <div className="space-y-4">
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">人物需求 / 关键词</span>
                        <textarea autoFocus rows={4} value={p.query} maxLength={2000} disabled={generating}
                                  className={proseFieldClass}
                                  onChange={e => p.onQuery(e.target.value)}
                                  placeholder={'例如：领主的亲戚；主角的师父；一个表面温和的反派。\n可以写身份、关系、关键词或人数；留空则根据当前上下文设计 1–2 位补位人物。'}/>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">补充要求（可选）</span>
                        <textarea rows={3} value={p.instruction} maxLength={2000} disabled={generating}
                                  className={fieldClass}
                                  onChange={e => p.onInstruction(e.target.value)}
                                  placeholder="例如：生成 3 个；其中一人是女性；避免与主角正面冲突；补一个内部叛徒。"/>
                    </label>
                    <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                        <Sparkles size={15} className="mt-px shrink-0 text-primary"/>
                        <span>会读取故事基础、世界观、大纲、已有人物与近期剧情，并用你的输入检索相关章节和已批准记忆。可生成一位或多位候选，结果先进入预览，确认或修改后才写入档案。</span>
                    </div>
                    {generating && <div className="flex items-center gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                        <LoaderCircle className="animate-spin text-primary" size={15}/>
                        <span>正在检索上下文并生成人物，通常需要几十秒，请稍候…</span>
                    </div>}
                </div>
                <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                    <small className="type-caption text-muted-foreground">点击「生成人物」才会调用模型；不会直接入库。</small>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={p.onCancel} disabled={!!p.busy}>
                            取消
                        </Button>
                        <Button onClick={p.onSubmit} disabled={!!p.busy}>
                            {generating ? <LoaderCircle className="animate-spin" size={15}/> : <WandSparkles size={15}/>}
                            {generating ? '生成中…' : '生成人物'}
                        </Button>
                    </div>
                </DialogFooter>
            </>}

            {p.preview && <>
                <p className="m-0 type-caption text-muted-foreground">
                    已生成 {drafts.length} 位人物候选，可修改内容并勾选要保存的人物；未勾选的不会入库。
                </p>
                {p.preview.is_demo && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                    <AlertCircle size={15} className="mt-px shrink-0"/>
                    <span>当前为演示模式或示例项目，以下为占位候选；配置模型 API 后可按项目上下文生成专属人物。</span>
                </div>}
                {conflicts.length > 0 && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                    <AlertCircle size={15} className="mt-px shrink-0"/>
                    <span>以下名称与已有人物重名，建议修改后再保存：{conflicts.join('、')}</span>
                </div>}
                {keyword && <div className="space-y-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <Search size={14} className="shrink-0 text-primary"/>
                        {hits.length > 0
                            ? <span>关键词检索命中 {hits.length} 条参考：{hits.slice(0, 4).map(hit => `${HIT_KIND_LABEL[hit.kind]}「${hit.title}」`).join('、')}{hits.length > 4 ? ' 等' : ''}</span>
                            : <span>未检索到与输入直接相关的历史记录，已依据项目设定上下文生成。</span>}
                    </div>
                    {hits.length > 0 && <details className="pl-6">
                        <summary className="cursor-pointer select-none type-caption text-primary">查看检索片段</summary>
                        <ul className="mt-2 space-y-1.5">
                            {hits.map(hit => <li key={`${hit.kind}:${hit.id}`} className="type-caption">
                                <b className="font-medium text-foreground/90">[{HIT_KIND_LABEL[hit.kind]}]</b>{' '}
                                {hit.chapter_number != null ? `第 ${hit.chapter_number} 章 · ` : ''}
                                {hit.title}：{hit.snippet}
                            </li>)}
                        </ul>
                    </details>}
                </div>}

                <div className="max-h-[58vh] space-y-3 overflow-y-auto pr-1">
                    {drafts.map((draft, index) => <section key={index}
                                                             className={cn('space-y-3 rounded-lg border border-line bg-panel-raised px-4 py-4 transition-opacity',
                                                                 !draft.selected && 'opacity-60')}>
                        <div className="flex items-center justify-between gap-3">
                            <label className="flex w-fit cursor-pointer items-center gap-2 type-caption text-foreground/80">
                                <input type="checkbox" className="size-4 accent-primary" checked={draft.selected}
                                       disabled={saving}
                                       onChange={e => patchDraft(index, {selected: e.target.checked})}/>
                                保存这位人物
                            </label>
                            <span className="type-caption text-muted-foreground">候选 {index + 1}</span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">人物姓名</span>
                                <input value={draft.name} className={fieldClass} disabled={!draft.selected || saving}
                                       onChange={e => patchDraft(index, {name: e.target.value})}/>
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">角色定位</span>
                                <input value={draft.role} className={fieldClass} disabled={!draft.selected || saving}
                                       onChange={e => patchDraft(index, {role: e.target.value})}/>
                            </label>
                        </div>
                        <label className="flex max-w-48 flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">状态</span>
                            <select value={draft.status} className={fieldClass} disabled={!draft.selected || saving}
                                    onChange={e => patchDraft(index, {status: e.target.value})}>
                                <option value="alive">存活</option>
                                <option value="dead">死亡</option>
                                <option value="unknown">未知</option>
                            </select>
                        </label>
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">人物档案</span>
                            <textarea rows={6} value={draft.profile} className={proseFieldClass}
                                      disabled={!draft.selected || saving}
                                      onChange={e => patchDraft(index, {profile: e.target.value})}/>
                        </label>
                        <div className="space-y-1.5">
                            <span className="type-caption text-foreground/80">当前状态</span>
                            <StateRowsEditor rows={draft.state_rows}
                                             onChange={rows => patchDraft(index, {state_rows: rows})}/>
                        </div>
                    </section>)}
                </div>

                <DialogFooter className="mt-2 flex-col items-start gap-2 border-t border-line pt-3.5 sm:flex-col">
                    <small className="type-caption text-muted-foreground">
                        保存后才会写入人物档案库；取消不会保存本次候选。
                    </small>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={p.onReset} disabled={!!p.busy}>
                            <ArrowLeft size={15}/>返回修改
                        </Button>
                        <Button onClick={save} disabled={!!p.busy || !canSave}>
                            {saving ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                            {saving ? '保存中…' : `保存所选人物（${selected.length}）`}
                        </Button>
                    </div>
                </DialogFooter>
            </>}
        </DialogContent>
    </Dialog>
}
