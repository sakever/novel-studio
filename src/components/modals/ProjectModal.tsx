import {LoaderCircle, Plus, Sparkles, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

export type ProjectForm = {
    title: string;
    genre: string;
    platform: string;
    premise: string;
    world_bible: string
}

export const EMPTY_PROJECT_FORM: ProjectForm = {title: '', genre: '玄幻修仙', platform: '番茄小说', premise: '', world_bible: ''}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 type-body focus-visible:outline-2 focus-visible:outline-ring'
const proseFieldClass = fieldClass + ' font-serif'

type Props = {
    open: boolean
    form: ProjectForm
    busy: string
    onForm: (patch: Partial<ProjectForm>) => void
    onCancel: () => void
    onSubmit: () => void
    onCreateAndGenerate: () => void
}

export default function ProjectModal(p: Props) {
    return <Dialog open={p.open} onOpenChange={open => !open && p.onCancel()}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">NEW NOVEL PROJECT</span>
                <DialogTitle className="font-serif">创建小说项目</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">小说名称</span>
                    <input autoFocus value={p.form.title} className={fieldClass}
                           onChange={e => p.onForm({title: e.target.value})} placeholder="例如：雾海修行录"/>
                </label>
                <label className="block space-y-1.5">
                    <span className="type-caption font-medium text-muted-foreground">今天想写什么故事…</span>
                    <textarea rows={6} value={p.form.premise} className={proseFieldClass}
                              onChange={e => p.onForm({premise: e.target.value})}
                              placeholder={'想到哪写到哪，不用追求完整，比如：\n\n「一个落魄的外卖骑手，深夜接到一单来自三十年后的配送，从此卷入横跨三百年的阴谋。」\n\n可以聊聊：主角是谁、TA 过着什么日子、TA 遇到了什么麻烦或奇遇、这个故事里最让你兴奋的画面是什么。'}/>
                </label>
                <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                    <Sparkles size={15} className="mt-px shrink-0 text-primary"/>
                    <span>哪怕只有一句话也可以开始——之后可以让 AI 帮你扩展，或随时在设定中补充。</span>
                </div>
                <details className="rounded-md border border-line px-3 py-2.5">
                    <summary className="cursor-pointer type-body">更多设定</summary>
                    <div className="mt-3 space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <label className="block space-y-1.5">
                                <span className="type-caption font-medium text-muted-foreground">题材</span>
                                <input value={p.form.genre} className={fieldClass}
                                       onChange={e => p.onForm({genre: e.target.value})}/>
                            </label>
                            <label className="block space-y-1.5">
                                <span className="type-caption font-medium text-muted-foreground">发布平台</span>
                                <input value={p.form.platform} className={fieldClass}
                                       onChange={e => p.onForm({platform: e.target.value})}/>
                            </label>
                        </div>
                        <label className="block space-y-1.5">
                            <span className="type-caption font-medium text-muted-foreground">初始世界观（可稍后补充）</span>
                            <textarea rows={4} value={p.form.world_bible} className={proseFieldClass}
                                      onChange={e => p.onForm({world_bible: e.target.value})}
                                      placeholder="世界规则、力量体系、时代背景……"/>
                        </label>
                    </div>
                </details>
            </div>
            <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                <small className="type-caption text-muted-foreground">项目数据默认保存在本机 data/ 目录。</small>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={p.onCreateAndGenerate} disabled={!!p.busy}>
                        {p.busy === 'create-project' ? <LoaderCircle className="animate-spin" size={15}/> : <WandSparkles size={15}/>}
                        创建并生成设定
                    </Button>
                    <Button onClick={p.onSubmit} disabled={!!p.busy}>
                        {p.busy === 'create-project' ? <LoaderCircle className="animate-spin" size={15}/> : <Plus size={15}/>}创建项目
                    </Button>
                </div>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}
