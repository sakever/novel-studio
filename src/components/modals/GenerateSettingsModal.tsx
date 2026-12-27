'use client'

import {useEffect, useState} from 'react'
import {AlertCircle, ArrowLeft, Check, LoaderCircle, Sparkles, WandSparkles, X} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {cn, formatNumber} from '@/lib/utils'
import type {GeneratedSettings, Project, WorldSetting} from '@/lib/types'

type SectionKey = 'basic' | 'rules' | 'outline' | 'style'

const SECTIONS: Array<{key: SectionKey; label: string; desc: string}> = [
    {key: 'basic', label: '故事基础', desc: '作品定位、题材、发布平台与核心卖点。'},
    {key: 'rules', label: '世界运行规则', desc: '天地结构、力量体系、经济资源、地理势力、历史约束与禁忌。'},
    {key: 'outline', label: '全书大纲', desc: '故事主线、阶段目标，以及卷与卷之间的升级关系。'},
    {key: 'style', label: '文风档案', desc: '视角、叙事节奏、对话风格、描写密度与表达禁忌。'},
]

const fieldClass = 'w-full rounded-sm border border-line bg-panel-raised px-3 py-2.5 type-body outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50'
const proseFieldClass = fieldClass + ' font-serif'

type Props = {
    project: Project
    worldSettings: WorldSetting[]
    open: boolean
    busy: string
    idea: string
    instruction: string
    preview: GeneratedSettings | null
    onIdea: (value: string) => void
    onInstruction: (value: string) => void
    onCancel: () => void
    onSubmit: () => void
    onReset: () => void
    onApply: (patch: Partial<Project>) => void
}

export default function GenerateSettingsModal(p: Props) {
    const generating = p.busy === 'generate-settings'
    const [tab, setTab] = useState<SectionKey>('basic')
    const [draft, setDraft] = useState<GeneratedSettings | null>(null)
    const [selected, setSelected] = useState<Record<SectionKey, boolean>>({
        basic: true, rules: true, outline: true, style: true,
    })

    useEffect(() => {
        if (!p.preview) {
            setDraft(null)
            return
        }
        setDraft({...p.preview})
        setTab('basic')
        setSelected({basic: true, rules: true, outline: true, style: true})
    }, [p.preview])

    useEffect(() => {
        if (p.open && !p.preview) setTab('basic')
    }, [p.open, p.preview])

    const setField = (patch: Partial<GeneratedSettings>) =>
        setDraft(current => current && {...current, ...patch})

    const hasCategory = (key: SectionKey) => p.worldSettings.some(row => row.category === key)
    const overwrites: Record<SectionKey, string> = {
        basic: hasCategory('basic') || p.project.title.trim()
            ? '应用后将更新作品名称、题材、平台，并替换「故事基础」下现有的设定条目。'
            : '',
        rules: hasCategory('rules') ? '应用后将替换「世界运行规则」下现有的设定条目。' : '',
        outline: hasCategory('outline') ? '应用后将替换「全书 / 当前卷大纲」下现有的设定条目。' : '',
        style: hasCategory('style') ? '应用后将替换「文风档案」下现有的设定条目。' : '',
    }

    const selectedCount = SECTIONS.filter(section => selected[section.key]).length

    const apply = () => {
        if (!draft) return
        const patch: Partial<Project> = {}
        if (selected.basic) {
            patch.title = draft.title.trim()
            patch.genre = draft.genre.trim()
            patch.platform = draft.platform.trim()
            patch.premise = draft.premise.trim()
        }
        if (selected.rules) patch.world_bible = draft.world_bible.trim()
        if (selected.outline) patch.story_outline = draft.story_outline.trim()
        if (selected.style) patch.style_guide = draft.style_guide.trim()
        p.onApply(patch)
    }

    return <Dialog open={p.open} onOpenChange={open => { if (!open && !p.busy) p.onCancel() }}>
        <DialogContent className={cn('border-line bg-panel', draft ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
            <DialogHeader>
                <span className="type-eyebrow text-muted-foreground">
                    {draft ? 'SETTINGS DRAFT' : 'WORLDBUILDING ASSISTANT'}
                </span>
                <DialogTitle className="font-serif type-title">
                    {draft ? '生成结果预览' : 'AI 生成小说设定'}
                </DialogTitle>
            </DialogHeader>

            {!draft && <>
                <div className="space-y-4">
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">故事想法 / 灵感</span>
                        <textarea autoFocus rows={7} value={p.idea} maxLength={4000} disabled={generating}
                                  className={proseFieldClass}
                                  onChange={e => p.onIdea(e.target.value)}
                                  placeholder={'想到哪写到哪，比如：\n「一个现代社畜穿越到修仙界，发现自己只能靠经营一家深夜食堂换取修行资源。」\n\n可以写：主角是谁、TA 想做什么、遇到了什么麻烦，或你最想看到的画面。'}/>
                    </label>
                    <label className="block space-y-1.5">
                        <span className="type-caption font-medium text-muted-foreground">补充要求（可选）</span>
                        <textarea rows={3} value={p.instruction} maxLength={2000} disabled={generating}
                                  className={fieldClass}
                                  onChange={e => p.onInstruction(e.target.value)}
                                  placeholder="例如：轻松诙谐；单女主；偏番茄风格；篇幅约 200 万字；明确避开系统流。"/>
                    </label>
                    <div className="flex gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                        <Sparkles size={15} className="mt-px shrink-0 text-primary"/>
                        <span>会一次生成故事基础、世界运行规则、全书大纲与文风档案。结果先进入预览，逐节确认后才写入世界观设定。</span>
                    </div>
                    {generating && <div className="flex items-center gap-2 rounded-md border border-line bg-panel-raised px-3 py-2 type-caption text-muted-foreground">
                        <LoaderCircle className="animate-spin text-primary" size={15}/>
                        <span>正在生成设定，通常需要几十秒，请稍候…</span>
                    </div>}
                </div>
                <DialogFooter className="mt-2 flex-col items-start gap-2 sm:flex-col">
                    <small className="type-caption text-muted-foreground">点击「开始生成」才会调用模型；取消不会发出任何请求。</small>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={p.onCancel} disabled={!!p.busy}>
                            <X size={15}/>取消
                        </Button>
                        <Button onClick={p.onSubmit} disabled={!!p.busy || !p.idea.trim()}>
                            {generating ? <LoaderCircle className="animate-spin" size={15}/> : <WandSparkles size={15}/>}
                            {generating ? '生成中…' : '开始生成'}
                        </Button>
                    </div>
                </DialogFooter>
            </>}

            {draft && <>
                <p className="m-0 type-caption text-muted-foreground">
                    以下为模型生成的草稿，可逐节修改；取消勾选的内容不会被采用。应用后会立即写入对应分类的设定条目（按 Markdown 标题拆分为子节点）。
                </p>
                <Tabs value={tab} onValueChange={value => setTab(value as SectionKey)}>
                    <TabsList className="w-full">
                        {SECTIONS.map(section => <TabsTrigger key={section.key} value={section.key} className="type-caption">
                            {section.label}
                        </TabsTrigger>)}
                    </TabsList>
                    <TabsContent value="basic" className="max-h-[56vh] space-y-3.5 overflow-y-auto pr-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="m-0 type-caption text-muted-foreground">{SECTIONS[0].desc}</p>
                            <label className="flex w-fit cursor-pointer items-center gap-2 type-caption text-foreground/80">
                                <input type="checkbox" className="size-4 accent-primary"
                                       checked={selected.basic}
                                       onChange={e => setSelected(prev => ({...prev, basic: e.target.checked}))}/>
                                采用本节内容
                            </label>
                        </div>
                        {overwrites.basic && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>{overwrites.basic}</span>
                        </div>}
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">作品名称</span>
                            <input value={draft.title} disabled={!selected.basic} className={fieldClass}
                                   onChange={e => setField({title: e.target.value})}/>
                        </label>
                        <div className="grid gap-3.5 sm:grid-cols-2">
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">题材</span>
                                <input value={draft.genre} disabled={!selected.basic} className={fieldClass}
                                       onChange={e => setField({genre: e.target.value})}/>
                            </label>
                            <label className="flex flex-col gap-1.5">
                                <span className="type-caption text-foreground/80">发布平台</span>
                                <input value={draft.platform} disabled={!selected.basic} className={fieldClass}
                                       onChange={e => setField({platform: e.target.value})}/>
                            </label>
                        </div>
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">故事简介</span>
                            <textarea rows={5} value={draft.premise} disabled={!selected.basic} className={proseFieldClass}
                                      onChange={e => setField({premise: e.target.value})}/>
                        </label>
                        <p className="m-0 type-caption text-muted-foreground">
                            目标字数保持当前设置（{formatNumber(p.project.target_words)} 字），不随本次生成改动。
                        </p>
                    </TabsContent>

                    <TabsContent value="rules" className="max-h-[56vh] space-y-3.5 overflow-y-auto pr-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="m-0 type-caption text-muted-foreground">{SECTIONS[1].desc}</p>
                            <label className="flex w-fit cursor-pointer items-center gap-2 type-caption text-foreground/80">
                                <input type="checkbox" className="size-4 accent-primary"
                                       checked={selected.rules}
                                       onChange={e => setSelected(prev => ({...prev, rules: e.target.checked}))}/>
                                采用本节内容
                            </label>
                        </div>
                        {overwrites.rules && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>{overwrites.rules}</span>
                        </div>}
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">世界观圣经</span>
                            <textarea rows={16} value={draft.world_bible} disabled={!selected.rules} className={proseFieldClass}
                                      onChange={e => setField({world_bible: e.target.value})}/>
                        </label>
                    </TabsContent>

                    <TabsContent value="outline" className="max-h-[56vh] space-y-3.5 overflow-y-auto pr-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="m-0 type-caption text-muted-foreground">{SECTIONS[2].desc}</p>
                            <label className="flex w-fit cursor-pointer items-center gap-2 type-caption text-foreground/80">
                                <input type="checkbox" className="size-4 accent-primary"
                                       checked={selected.outline}
                                       onChange={e => setSelected(prev => ({...prev, outline: e.target.checked}))}/>
                                采用本节内容
                            </label>
                        </div>
                        {overwrites.outline && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>{overwrites.outline}</span>
                        </div>}
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">全书 / 当前卷大纲</span>
                            <textarea rows={16} value={draft.story_outline} disabled={!selected.outline} className={proseFieldClass}
                                      onChange={e => setField({story_outline: e.target.value})}/>
                        </label>
                    </TabsContent>

                    <TabsContent value="style" className="max-h-[56vh] space-y-3.5 overflow-y-auto pr-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="m-0 type-caption text-muted-foreground">{SECTIONS[3].desc}</p>
                            <label className="flex w-fit cursor-pointer items-center gap-2 type-caption text-foreground/80">
                                <input type="checkbox" className="size-4 accent-primary"
                                       checked={selected.style}
                                       onChange={e => setSelected(prev => ({...prev, style: e.target.checked}))}/>
                                采用本节内容
                            </label>
                        </div>
                        {overwrites.style && <div className="flex gap-2 rounded-sm border border-amber/30 bg-amber/10 px-3 py-2 type-caption text-amber">
                            <AlertCircle size={15} className="mt-px shrink-0"/>
                            <span>{overwrites.style}</span>
                        </div>}
                        <label className="flex flex-col gap-1.5">
                            <span className="type-caption text-foreground/80">文风与叙事规范</span>
                            <textarea rows={12} value={draft.style_guide} disabled={!selected.style} className={proseFieldClass}
                                      onChange={e => setField({style_guide: e.target.value})}/>
                        </label>
                    </TabsContent>
                </Tabs>
                <DialogFooter className="mt-2 flex-col items-start gap-2 border-t border-line pt-3.5 sm:flex-col">
                    <small className="type-caption text-muted-foreground">
                        应用后会立即保存到本地；被勾选分类下原有的设定条目会被替换。
                    </small>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={p.onReset} disabled={!!p.busy}>
                            <ArrowLeft size={15}/>返回修改
                        </Button>
                        <Button onClick={apply} disabled={!!p.busy || selectedCount === 0}>
                            <Check size={15}/>应用所选设定（{selectedCount}）
                        </Button>
                    </div>
                </DialogFooter>
            </>}
        </DialogContent>
    </Dialog>
}
