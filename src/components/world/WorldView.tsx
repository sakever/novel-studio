import {AlertCircle, Check, Globe2, Library, LoaderCircle, PenLine} from 'lucide-react'
import {Button} from '@/components/ui/button'
import type {Project} from '@/lib/types'

type Props = {
    project: Project
    busy: string
    worldDirty: boolean
    onEdit: (patch: Partial<Project>) => void
    onSave: () => void
}

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'
const proseFieldClass = fieldClass + ' font-serif'

function SectionHeading({icon: Icon, title, hint}: { icon: typeof Globe2; title: string; hint: string }) {
    return <div className="mb-4 flex items-center gap-3">
        <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary"><Icon size={18}/></span>
        <div>
            <h3 className="font-serif text-base">{title}</h3>
            <small className="text-xs text-muted-foreground">{hint}</small>
        </div>
    </div>
}

export default function WorldView(p: Props) {
    const set = (patch: Partial<Project>) => p.onEdit(patch)
    return <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <div className="text-[11px] tracking-widest text-muted-foreground">WORLD BIBLE</div>
                <h1 className="font-serif text-xl">世界观设定</h1>
                <p className="mt-1 text-sm text-muted-foreground">世界规则是故事运行的底层逻辑。先记录已确定内容，未知部分可以留白。</p>
            </div>
            <Button onClick={p.onSave} disabled={!!p.busy}>
                {p.busy === 'save-project' ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                {p.worldDirty ? '保存设定' : '已保存'}
            </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-lg border border-line bg-panel p-5">
                <SectionHeading icon={Globe2} title="故事基础" hint="定位、题材和核心卖点"/>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">作品名称</span>
                    <input value={p.project.title} onChange={e => set({title: e.target.value})} className={fieldClass}/>
                </label>
                <div className="grid grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-muted-foreground">题材</span>
                        <input value={p.project.genre} onChange={e => set({genre: e.target.value})} className={fieldClass}/>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-muted-foreground">发布平台</span>
                        <input value={p.project.platform} onChange={e => set({platform: e.target.value})} className={fieldClass}/>
                    </label>
                </div>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">目标字数（可选）</span>
                    <input type="number" value={p.project.target_words}
                           onChange={e => set({target_words: Number(e.target.value)})} className={fieldClass}/>
                </label>
                <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 text-xs text-muted-foreground">
                    <AlertCircle size={15} className="mt-px shrink-0"/>
                    <span>目标字数只用于工作台的「目标完成度」统计，不影响 AI 生成，不确定就保持默认。</span>
                </div>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">故事简介</span>
                    <textarea rows={4} value={p.project.premise} onChange={e => set({premise: e.target.value})}
                              className={proseFieldClass}
                              placeholder="一句话卖点、主角处境、核心矛盾……"/>
                </label>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">全书 / 当前卷大纲</span>
                    <textarea rows={7} value={p.project.story_outline} onChange={e => set({story_outline: e.target.value})}
                              className={proseFieldClass}
                              placeholder="故事主线、阶段目标、卷与卷之间的升级关系……"/>
                </label>
            </div>

            <div className="space-y-4 rounded-lg border border-line bg-panel p-5">
                <SectionHeading icon={Library} title="世界规则" hint="世界运行的客观约束"/>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">世界观圣经</span>
                    <textarea rows={18} value={p.project.world_bible} onChange={e => set({world_bible: e.target.value})}
                              className={proseFieldClass}
                              placeholder={'例如：\n## 世界结构\n## 力量/修炼体系\n## 货币与经济\n## 地理与势力\n## 历史与重要事件\n## 禁止违反的规则'}/>
                </label>
                <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 text-xs text-muted-foreground">
                    <AlertCircle size={15} className="mt-px shrink-0"/>
                    <span>只把已确认的设定写入这里；AI 建议先作为草稿审核。</span>
                </div>
            </div>

            <div className="space-y-4 rounded-lg border border-line bg-panel p-5 lg:col-span-2">
                <SectionHeading icon={PenLine} title="文风档案" hint="可随创作迭代的表达约定"/>
                <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-muted-foreground">文风与叙事规范</span>
                    <textarea rows={7} value={p.project.style_guide} onChange={e => set({style_guide: e.target.value})}
                              className={proseFieldClass}
                              placeholder={'视角：第三人称有限视角\n叙事节奏：长短句结合\n对话：人物声音有区分\n描写密度：适中\n幽默：自然融入人物互动\n禁忌：避免套路化总结、重复解释……'}/>
                </label>
            </div>
        </div>
    </div>
}
