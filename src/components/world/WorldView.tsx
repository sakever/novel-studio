import {useState} from 'react'
import {AlertCircle, Check, ChevronRight, LoaderCircle, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import PageHeader from '@/components/composed/PageHeader'
import type {Project} from '@/lib/types'

type Props = {
    project: Project
    busy: string
    worldDirty: boolean
    onEdit: (patch: Partial<Project>) => void
    onSave: () => void
    onGenerate: () => void
}

type SectionKey = 'basic' | 'rules' | 'outline' | 'style'

type SectionDef = {
    key: SectionKey
    title: string
    desc: string
    action: string
    snippet: (project: Project) => string
}

const fieldClass = 'w-full rounded-sm border border-line bg-panel-raised px-3 py-2.5 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const proseFieldClass = fieldClass + ' font-serif'

const previewText = (text: string) =>
    text.replace(/\r\n?/g, '\n').replace(/^#{1,6}\s+/gm, '').replace(/\s+/g, ' ').trim()

const SECTIONS: SectionDef[] = [
    {
        key: 'basic',
        title: '故事基础',
        desc: '作品定位、题材、发布平台、目标篇幅与核心卖点。',
        action: '编辑基础',
        snippet: project => project.premise || '尚未填写故事简介。',
    },
    {
        key: 'rules',
        title: '世界运行规则',
        desc: '天地结构、力量体系、经济资源、地理势力、历史约束与禁忌。',
        action: '编辑规则',
        snippet: project => project.world_bible || '尚未填写世界观圣经。',
    },
    {
        key: 'outline',
        title: '全书 / 当前卷大纲',
        desc: '故事主线、阶段目标，以及卷与卷之间的升级关系。',
        action: '编辑大纲',
        snippet: project => project.story_outline || '尚未填写故事大纲。',
    },
    {
        key: 'style',
        title: '文风档案',
        desc: '视角、叙事节奏、对话风格、描写密度与表达禁忌。',
        action: '编辑文风',
        snippet: project => project.style_guide || '尚未填写文风规范。',
    },
]

export default function WorldView(p: Props) {
    const [openSection, setOpenSection] = useState<SectionKey | null>(null)
    const set = (patch: Partial<Project>) => p.onEdit(patch)
    const active = SECTIONS.find(section => section.key === openSection) || null
    const saving = p.busy === 'save-project'

    return <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-6 lg:px-7">
        <PageHeader eyebrow="WORLDBUILDING" title="世界观设定"
                    description="按世界运行规则组织设定，让 AI 在剧情需要时读取相关资料；也可以输入一个想法，让 AI 生成四类设定初稿。"
                    note={<div className="wb-scope-note">✦ 只把已确认的设定写入这里；AI 建议先作为草稿审核</div>}
                    action={<div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" onClick={p.onGenerate} disabled={!!p.busy}>
                            <WandSparkles size={15}/>AI 生成设定
                        </Button>
                        <Button onClick={p.onSave} disabled={!!p.busy}>
                            {saving ? <LoaderCircle className="animate-spin" size={15}/> : <Check size={15}/>}
                            {p.worldDirty ? '保存设定' : '已保存'}
                        </Button>
                    </div>}/>

        <div className="grid gap-3.5 md:grid-cols-2">
            {SECTIONS.map(section => {
                const rawSnippet = section.snippet(p.project)
                const filled = !!rawSnippet && !rawSnippet.startsWith('尚未')
                const snippet = filled ? previewText(rawSnippet) : rawSnippet
                return <article key={section.key} className="wb-panel flex flex-col p-5">
                    <h3 className="m-0 mb-2 font-serif type-heading">{section.title}</h3>
                    <p className="m-0 type-caption text-muted-foreground">{section.desc}</p>
                    <div className="mt-3 h-14 rounded-sm border border-line bg-panel-raised px-3 py-2">
                        <p className="line-clamp-2 type-caption text-foreground/75">{snippet}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2">
                        <Button variant="outline" size="sm" onClick={() => setOpenSection(section.key)}>
                            {section.action}<ChevronRight size={14}/>
                        </Button>
                        <span className={`type-caption ${filled ? 'text-moss' : 'text-muted-foreground'}`}>
                            {filled ? '已填写' : '待补充'}
                        </span>
                    </div>
                </article>
            })}
        </div>

        <Dialog open={!!active} onOpenChange={open => { if (!open && !p.busy) setOpenSection(null) }}>
            <DialogContent className="border-line bg-panel sm:max-w-3xl">
                {active && <>
                    <DialogHeader>
                        <span className="wb-eyebrow">WORLDBUILDING</span>
                        <DialogTitle className="font-serif type-title">{active.title}</DialogTitle>
                    </DialogHeader>
                    <p className="type-caption text-muted-foreground">{active.desc}</p>

                    <div className="max-h-[62vh] space-y-3.5 overflow-y-auto pr-1">
                        {active.key === 'basic' && <>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">作品名称</span>
                                <input value={p.project.title} onChange={e => set({title: e.target.value})} className={fieldClass}/>
                            </label>
                            <div className="grid gap-3.5 sm:grid-cols-2">
                                <label className="flex flex-col gap-1.5">
                                    <span className="type-caption text-foreground/80">题材</span>
                                    <input value={p.project.genre} onChange={e => set({genre: e.target.value})} className={fieldClass}/>
                                </label>
                                <label className="flex flex-col gap-1.5">
                                    <span className="type-caption text-foreground/80">发布平台</span>
                                    <input value={p.project.platform} onChange={e => set({platform: e.target.value})} className={fieldClass}/>
                                </label>
                            </div>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">目标字数（可选）</span>
                                <input type="number" value={p.project.target_words}
                                       onChange={e => set({target_words: Number(e.target.value)})} className={fieldClass}/>
                            </label>
                            <div className="flex gap-2 rounded-sm border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                                <AlertCircle size={15} className="mt-px shrink-0"/>
                                <span>目标字数只用于工作台的「目标完成度」统计，不影响 AI 生成，不确定就保持默认。</span>
                            </div>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">故事简介</span>
                                <textarea rows={5} value={p.project.premise} onChange={e => set({premise: e.target.value})}
                                          className={proseFieldClass}
                                          placeholder="一句话卖点、主角处境、核心矛盾……"/>
                            </label>
                        </>}

                        {active.key === 'rules' && <>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">世界观圣经</span>
                                <textarea rows={16} value={p.project.world_bible} onChange={e => set({world_bible: e.target.value})}
                                          className={proseFieldClass}
                                          placeholder={'例如：\n## 世界结构\n## 力量/修炼体系\n## 货币与经济\n## 地理与势力\n## 历史与重要事件\n## 禁止违反的规则'}/>
                            </label>
                            <div className="flex gap-2 rounded-sm border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                                <AlertCircle size={15} className="mt-px shrink-0"/>
                                <span>只把已确认的设定写入这里；AI 建议先作为草稿审核。</span>
                            </div>
                        </>}

                        {active.key === 'outline' && (
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">全书 / 当前卷大纲</span>
                                <textarea rows={14} value={p.project.story_outline} onChange={e => set({story_outline: e.target.value})}
                                          className={proseFieldClass}
                                          placeholder="故事主线、阶段目标、卷与卷之间的升级关系……"/>
                            </label>
                        )}

                        {active.key === 'style' && (
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">文风与叙事规范</span>
                                <textarea rows={12} value={p.project.style_guide} onChange={e => set({style_guide: e.target.value})}
                                          className={proseFieldClass}
                                          placeholder={'视角：第三人称有限视角\n叙事节奏：长短句结合\n对话：人物声音有区分\n描写密度：适中\n幽默：自然融入人物互动\n禁忌：避免套路化总结、重复解释……'}/>
                            </label>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                        <small className="type-caption text-muted-foreground">
                            {p.worldDirty ? '修改会暂存在当前页面，点击「保存设定」后写入本地。' : '当前设定已保存。'}
                        </small>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" disabled={!!p.busy} onClick={() => setOpenSection(null)}>
                                关闭
                            </Button>
                            <Button size="sm" disabled={!!p.busy} onClick={p.onSave}>
                                {saving ? <LoaderCircle className="animate-spin" size={14}/> : <Check size={14}/>}
                                保存设定
                            </Button>
                        </div>
                    </div>
                </>}
            </DialogContent>
        </Dialog>
    </div>
}
