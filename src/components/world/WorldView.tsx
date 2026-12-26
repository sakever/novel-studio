import {useState} from 'react'
import {AlertCircle, Check, LoaderCircle, WandSparkles} from 'lucide-react'
import {Button} from '@/components/ui/button'
import PageHeader from '@/components/composed/PageHeader'
import {cn} from '@/lib/utils'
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
    snippet: (project: Project) => string
}

const fieldClass = 'w-full rounded-md border border-input bg-panel px-3 py-2.5 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20'
const proseFieldClass = fieldClass + ' min-h-40 resize-y font-serif leading-relaxed'

const previewText = (text: string) =>
    text.replace(/\r\n?/g, '\n').replace(/^#{1,6}\s+/gm, '').replace(/\s+/g, ' ').trim()

const SECTIONS: SectionDef[] = [
    {
        key: 'basic',
        title: '故事基础',
        desc: '作品定位、题材、发布平台、目标篇幅与核心卖点。',
        snippet: project => project.premise || '尚未填写故事简介。',
    },
    {
        key: 'rules',
        title: '世界运行规则',
        desc: '天地结构、力量体系、经济资源、地理势力、历史约束与禁忌。',
        snippet: project => project.world_bible || '尚未填写世界观圣经。',
    },
    {
        key: 'outline',
        title: '全书 / 当前卷大纲',
        desc: '故事主线、阶段目标，以及卷与卷之间的升级关系。',
        snippet: project => project.story_outline || '尚未填写故事大纲。',
    },
    {
        key: 'style',
        title: '文风档案',
        desc: '视角、叙事节奏、对话风格、描写密度与表达禁忌。',
        snippet: project => project.style_guide || '尚未填写文风规范。',
    },
]

export default function WorldView(p: Props) {
    const [activeKey, setActiveKey] = useState<SectionKey>('basic')
    const set = (patch: Partial<Project>) => p.onEdit(patch)
    const active = SECTIONS.find(section => section.key === activeKey) || SECTIONS[0]
    const activeIndex = SECTIONS.findIndex(section => section.key === active.key)
    const saving = p.busy === 'save-project'
    const activeSnippet = active.snippet(p.project)
    const activeFilled = !!activeSnippet && !activeSnippet.startsWith('尚未')

    return <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-7">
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

        <div className="grid items-start gap-4 lg:grid-cols-[248px_minmax(0,1fr)]">
            {/* 左侧设定目录 */}
            <nav aria-label="设定目录" className="wb-panel p-2 lg:sticky lg:top-20">
                {SECTIONS.map((section, index) => {
                    const raw = section.snippet(p.project)
                    const filled = !!raw && !raw.startsWith('尚未')
                    const isActive = section.key === active.key
                    return <button key={section.key} type="button"
                                   aria-current={isActive ? 'true' : undefined}
                                   onClick={() => setActiveKey(section.key)}
                                   className={cn('block w-full rounded-sm px-3 py-3 text-left transition-colors',
                                       isActive
                                           ? 'bg-primary/10 shadow-[inset_2px_0_0_var(--primary)]'
                                           : 'hover:bg-primary/[0.05]')}>
                        <span className="flex items-center justify-between gap-2">
                            <strong className={cn('type-body', isActive ? 'text-primary' : 'font-medium')}>
                                <span className="mr-1.5 font-serif type-caption text-muted-foreground">{String(index + 1).padStart(2, '0')}</span>
                                {section.title}
                            </strong>
                            <span className={cn('shrink-0 type-caption', filled ? 'text-moss' : 'text-muted-foreground')}>
                                {filled ? '已填写' : '待补充'}
                            </span>
                        </span>
                        <span aria-hidden className="mt-1 line-clamp-2 pl-6 type-caption text-muted-foreground">
                            {filled ? previewText(raw) : section.desc}
                        </span>
                    </button>
                })}
            </nav>

            {/* 右侧文档编辑区 */}
            <section className="wb-panel">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                        <span className="wb-eyebrow">SECTION {String(activeIndex + 1).padStart(2, '0')} / {String(SECTIONS.length).padStart(2, '0')}</span>
                        <h2 className="m-0 mt-0.5 font-serif type-title">{active.title}</h2>
                        <p className="m-0 mt-1 type-caption text-muted-foreground">{active.desc}</p>
                    </div>
                    <span className={cn('rounded-full border px-2.5 py-1 type-caption',
                        activeFilled ? 'border-moss/30 bg-moss/[0.08] text-moss' : 'border-line bg-panel-raised text-muted-foreground')}>
                        {activeFilled ? '已填写' : '待补充'}
                    </span>
                </header>

                <div className="px-5 py-5 sm:px-6">
                    {active.key === 'basic' && <div className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">作品名称</span>
                                <input value={p.project.title} onChange={e => set({title: e.target.value})} className={fieldClass}/>
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">题材</span>
                                <input value={p.project.genre} onChange={e => set({genre: e.target.value})} className={fieldClass}/>
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">发布平台</span>
                                <input value={p.project.platform} onChange={e => set({platform: e.target.value})} className={fieldClass}/>
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">目标字数（可选）</span>
                                <input type="number" value={p.project.target_words}
                                       onChange={e => set({target_words: Number(e.target.value)})} className={fieldClass}/>
                            </label>
                        </div>
                        <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>目标字数只用于工作台的「目标完成度」统计，不影响 AI 生成，不确定就保持默认。</span>
                        </div>
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">故事简介</span>
                            <textarea rows={7} value={p.project.premise} onChange={e => set({premise: e.target.value})}
                                      className={proseFieldClass}
                                      placeholder="一句话卖点、主角处境、核心矛盾……"/>
                        </label>
                    </div>}

                    {active.key === 'rules' && <div className="space-y-4">
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">世界观圣经</span>
                            <textarea rows={18} value={p.project.world_bible} onChange={e => set({world_bible: e.target.value})}
                                      className={proseFieldClass}
                                      placeholder={'例如：\n## 世界结构\n## 力量/修炼体系\n## 货币与经济\n## 地理与势力\n## 历史与重要事件\n## 禁止违反的规则'}/>
                        </label>
                        <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>只把已确认的设定写入这里；AI 建议先作为草稿审核。</span>
                        </div>
                    </div>}

                    {active.key === 'outline' && (
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">全书 / 当前卷大纲</span>
                            <textarea rows={16} value={p.project.story_outline} onChange={e => set({story_outline: e.target.value})}
                                      className={proseFieldClass}
                                      placeholder="故事主线、阶段目标、卷与卷之间的升级关系……"/>
                        </label>
                    )}

                    {active.key === 'style' && (
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">文风与叙事规范</span>
                            <textarea rows={14} value={p.project.style_guide} onChange={e => set({style_guide: e.target.value})}
                                      className={proseFieldClass}
                                      placeholder={'视角：第三人称有限视角\n叙事节奏：长短句结合\n对话：人物声音有区分\n描写密度：适中\n幽默：自然融入人物互动\n禁忌：避免套路化总结、重复解释……'}/>
                        </label>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel-raised/40 px-5 py-3.5 sm:px-6">
                    <small className="type-caption text-muted-foreground">
                        {p.worldDirty ? '修改会暂存在当前页面，点击「保存设定」后写入本地。' : '当前设定已保存。'}
                    </small>
                    <Button size="sm" disabled={!!p.busy} onClick={p.onSave}>
                        {saving ? <LoaderCircle className="animate-spin" size={14}/> : <Check size={14}/>}
                        保存设定
                    </Button>
                </div>
            </section>
        </div>
    </div>
}
