import {useEffect, useMemo, useState} from 'react'
import {ArrowDown, ArrowUp, Braces, Plus, Trash2} from 'lucide-react'
import {api, isConflict} from '@/lib/api'
import {flash} from '@/lib/toast'
import {Button} from '@/components/ui/button'
import {Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle} from '@/components/ui/sheet'
import type {
    BackfillDefault,
    InputSource,
    JsonFieldNode,
    JsonImportTarget,
    MaterialNode,
    PromptBlock,
    PromptTemplate,
    PromptTemplateInput,
} from '@/lib/prompt-workbench/types'
import {DEFAULT_MATERIAL_KINDS} from '@/lib/prompt-workbench/types'
import {parseTemplateInput} from '@/lib/prompt-workbench/validation'
import JsonSchemaEditor from './JsonSchemaEditor'
import {cn} from '@/lib/utils'
import {badgeClass, fieldClass, helperClass, labelClass, selectClass, textareaClass} from './ui'

export type TemplateEditorMode = 'create' | 'edit'

type Props = {
    open: boolean
    mode: TemplateEditorMode
    projectId: string
    source: PromptTemplate | null
    nodes: MaterialNode[]
    onClose: () => void
    onSaved: (template: PromptTemplate, mode: TemplateEditorMode) => void
    onReload: () => Promise<void>
}

type Draft = {
    name: string
    description: string
    outputMode: 'text' | 'json'
    blocks: PromptBlock[]
    schema: JsonFieldNode | null
    titleFieldKey: string | null
    outputInstruction: string
    defaultBackfill: BackfillDefault
    jsonTarget: JsonImportTarget | null
}

const DEMO_SCHEMA: JsonFieldNode = {
    key: 'item', label: '生成结果', type: 'object', description: '', required: false,
    children: [
        {key: 'title', label: '标题', type: 'string', description: '', required: true, children: []},
        {key: 'content', label: '内容', type: 'text', description: '', required: false, children: []},
    ],
}

const cloneSchema = (schema: JsonFieldNode | null): JsonFieldNode | null =>
    schema ? JSON.parse(JSON.stringify(schema)) as JsonFieldNode : null

function createDraft(mode: TemplateEditorMode, source: PromptTemplate | null): Draft {
    if (source) {
        return {
            name: mode === 'create' ? `${source.name} 副本` : source.name,
            description: source.description,
            outputMode: source.output_mode,
            blocks: source.blocks.map(block => ({...block, ...(block.type === 'material' ? {kinds: [...block.kinds]} : {})})),
            schema: cloneSchema(source.schema),
            titleFieldKey: source.title_field_key,
            outputInstruction: source.output_instruction,
            defaultBackfill: {...source.default_backfill},
            jsonTarget: source.json_target ?? (source.output_mode === 'json' ? 'world_setting' : null),
        }
    }
    return {
        name: '',
        description: '',
        outputMode: 'text',
        blocks: [
            {id: 'role', type: 'text', title: '角色规范', text: ''},
            {id: 'materials', type: 'material', title: '参考素材', text: '', kinds: []},
        ],
        schema: null,
        titleFieldKey: null,
        outputInstruction: '',
        defaultBackfill: {mode: 'none'},
        jsonTarget: null,
    }
}

const BACKFILL_MODES: Array<[BackfillDefault['mode'], string]> = [
    ['none', '不写入（回填时再选择目标）'],
    ['chapter_body_append', '追加到当前章节正文'],
    ['chapter_body_replace', '替换当前章节正文'],
    ['chapter_outline_replace', '替换当前章节章纲'],
    ['new_world_setting', '追加为世界观设定小节'],
    ['new_methodology', '保存为写作方法库条目'],
]

const JSON_TARGETS: Array<[JsonImportTarget, string]> = [
    ['character', '保存为人物档案（人物与实体 + 记忆中心）'],
    ['world_setting', '追加到世界观设定（Markdown 小节）'],
]

const BLOCK_LABEL: Record<PromptBlock['type'], string> = {
    text: '文本块',
    material: '素材块',
    input: '输入块',
}

let blockCounter = 0

export default function TemplateEditorSheet(p: Props) {
    const {open, mode, source, projectId, nodes} = p
    const [name, setName] = useState('')
    const [description, setDescription] = useState('')
    const [outputMode, setOutputMode] = useState<'text' | 'json'>('text')
    const [blocks, setBlocks] = useState<PromptBlock[]>([])
    const [schema, setSchema] = useState<JsonFieldNode | null>(null)
    const [titleFieldKey, setTitleFieldKey] = useState<string | null>(null)
    const [outputInstruction, setOutputInstruction] = useState('')
    const [defaultBackfill, setDefaultBackfill] = useState<BackfillDefault>({mode: 'none'})
    const [jsonTarget, setJsonTarget] = useState<JsonImportTarget | null>(null)
    const [kindInputs, setKindInputs] = useState<Record<string, string>>({})
    const [errors, setErrors] = useState<string[]>([])
    const [busy, setBusy] = useState(false)
    const [dirty, setDirty] = useState(false)

    useEffect(() => {
        if (!open) return
        const draft = createDraft(mode, source)
        setName(draft.name)
        setDescription(draft.description)
        setOutputMode(draft.outputMode)
        setBlocks(draft.blocks)
        setSchema(draft.schema)
        setTitleFieldKey(draft.titleFieldKey)
        setOutputInstruction(draft.outputInstruction)
        setDefaultBackfill(draft.defaultBackfill)
        setJsonTarget(draft.jsonTarget)
        setKindInputs({})
        setErrors([])
        setBusy(false)
        setDirty(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, mode, source])

    const kindOptions = useMemo(() => {
        const kinds = new Set<string>([...DEFAULT_MATERIAL_KINDS, ...nodes.map(node => node.kind).filter(Boolean)])
        for (const block of blocks) {
            if (block.type === 'material') block.kinds.forEach(kind => kinds.add(kind))
        }
        return Array.from(kinds)
    }, [nodes, blocks])

    const patchBlock = (index: number, patch: Record<string, unknown>) => {
        setDirty(true)
        setBlocks(prev => prev.map((block, itemIndex) => itemIndex === index ? {...block, ...patch} as PromptBlock : block))
    }

    const addBlock = (type: PromptBlock['type']) => {
        setDirty(true)
        blockCounter += 1
        const suffix = `${Date.now().toString(36)}${blockCounter}`
        if (type === 'text') {
            setBlocks(prev => [...prev, {id: `text_${suffix}`, type: 'text', title: '固定文本', text: ''}])
        } else if (type === 'material') {
            setBlocks(prev => [...prev, {id: `material_${suffix}`, type: 'material', title: '素材块', text: '', kinds: []}])
        } else {
            setBlocks(prev => {
                const existing = new Set(prev.filter((block): block is Extract<PromptBlock, {type: 'input'}> => block.type === 'input').map(block => block.key))
                let index = 1
                let key = `input_${index}`
                while (existing.has(key)) key = `input_${++index}`
                return [...prev, {id: `input_${suffix}`, type: 'input', title: '输入项', text: '', key, defaultSource: {type: 'custom'}}]
            })
        }
    }

    const moveBlock = (index: number, direction: -1 | 1) => {
        const target = index + direction
        if (target < 0 || target >= blocks.length) return
        setDirty(true)
        setBlocks(prev => {
            const next = [...prev]
            ;[next[index], next[target]] = [next[target], next[index]]
            return next
        })
    }

    const removeBlock = (index: number) => {
        setDirty(true)
        setBlocks(prev => prev.filter((_, itemIndex) => itemIndex !== index))
    }

    const changeOutputMode = (next: 'text' | 'json') => {
        setDirty(true)
        setOutputMode(next)
        if (next === 'json') {
            if (!schema) {
                setSchema(cloneSchema(DEMO_SCHEMA))
                setTitleFieldKey('title')
            }
            if (!jsonTarget) setJsonTarget('world_setting')
        }
    }

    const toggleKind = (index: number, block: Extract<PromptBlock, {type: 'material'}>, kind: string) => {
        const normalized = kind.trim()
        if (!normalized) return
        const kinds = block.kinds.includes(normalized)
            ? block.kinds.filter(item => item !== normalized)
            : [...block.kinds, normalized]
        patchBlock(index, {kinds})
    }

    const changeDefaultBackfill = (nextMode: BackfillDefault['mode']) => {
        setDirty(true)
        setDefaultBackfill({mode: nextMode} as BackfillDefault)
    }

    const requestClose = () => {
        if (busy) return
        if (dirty && !window.confirm('放弃未保存的模板修改？')) return
        p.onClose()
    }

    const save = async () => {
        setErrors([])
        const candidate = {
            name,
            description,
            output_mode: outputMode,
            blocks,
            schema,
            title_field_key: titleFieldKey,
            output_instruction: outputInstruction,
            default_backfill: defaultBackfill,
            json_target: outputMode === 'json' ? (jsonTarget || 'world_setting') : null,
        }
        const parsed = parseTemplateInput(candidate)
        if (!parsed.ok) {
            setErrors(parsed.errors)
            return
        }
        setBusy(true)
        try {
            let saved: PromptTemplate
            if (mode === 'edit' && source) {
                saved = await api.updatePromptTemplate(projectId, source.id, {
                    ...parsed.value,
                    expected_revision: source.updated_at,
                })
            } else {
                saved = await api.createPromptTemplate(projectId, parsed.value as PromptTemplateInput)
            }
            flash(mode === 'edit' ? '任务模板已保存' : '任务模板已创建')
            setDirty(false)
            p.onSaved(saved, mode)
            p.onClose()
        } catch (e) {
            const message = e instanceof Error ? e.message : '保存模板失败'
            if (isConflict(e)) {
                flash(message, 'error')
                await p.onReload()
                p.onClose()
            } else {
                setErrors([message])
                flash(message, 'error')
            }
        } finally {
            setBusy(false)
        }
    }

    const renderDefaultSource = (index: number, block: Extract<PromptBlock, {type: 'input'}>) => {
        const sourceValue: InputSource = block.defaultSource
        const primary = sourceValue.type === 'custom'
            ? 'custom'
            : sourceValue.type === 'node'
                ? 'node'
                : sourceValue.chapterId === 'current'
                    ? `chapter:${sourceValue.field}`
                    : sourceValue.chapterId === 'previous'
                        ? `previous:${sourceValue.field}`
                        : 'chapter:specific'
        const setSource = (next: InputSource) => patchBlock(index, {defaultSource: next})
        const nodeExists = sourceValue.type === 'node' && nodes.some(node => node.id === sourceValue.nodeId)
        return <div className="grid gap-1.5 sm:grid-cols-2">
            <label className="grid gap-1.5">
                <span className={labelClass}>默认输入来源</span>
                <select value={primary} className={selectClass} onChange={event => {
                    const value = event.target.value
                    if (value === 'custom') setSource({type: 'custom'})
                    else if (value === 'chapter:body' || value === 'chapter:outline') {
                        setSource({type: 'chapter', chapterId: 'current', field: value === 'chapter:body' ? 'body' : 'outline'})
                    } else if (value === 'previous:body' || value === 'previous:outline') {
                        setSource({type: 'chapter', chapterId: 'previous', field: value === 'previous:body' ? 'body' : 'outline'})
                    } else if (value === 'node') {
                        setSource({type: 'node', nodeId: sourceValue.type === 'node' ? sourceValue.nodeId : nodes[0]?.id || ''})
                    }
                }}>
                    <option value="custom">自定义文本（运行时填写）</option>
                    <option value="chapter:body">当前章节正文</option>
                    <option value="chapter:outline">当前章节章纲</option>
                    <option value="previous:body">上一章正文</option>
                    <option value="previous:outline">上一章章纲</option>
                    <option value="node">固定素材节点</option>
                    {primary === 'chapter:specific' && sourceValue.type === 'chapter' && (
                        <option value="chapter:specific">指定章节 {sourceValue.chapterId} / {sourceValue.field === 'body' ? '正文' : '章纲'}</option>
                    )}
                </select>
            </label>
            {primary === 'node' && sourceValue.type === 'node' && (
                <label className="grid gap-1.5">
                    <span className={labelClass}>默认素材节点</span>
                    <select value={nodeExists ? sourceValue.nodeId : ''} className={selectClass}
                            onChange={event => setSource({type: 'node', nodeId: event.target.value})}>
                        <option value="" disabled>选择素材节点</option>
                        {!nodeExists && sourceValue.nodeId && <option value={sourceValue.nodeId}>（节点已不存在）</option>}
                        {nodes.map(node => <option key={node.id} value={node.id}>{node.title}</option>)}
                    </select>
                </label>
            )}
        </div>
    }

    return <Sheet open={open} onOpenChange={next => { if (!next) requestClose() }}>
        <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-3xl">
            <SheetHeader className="border-b border-line p-4 pr-12">
                <SheetTitle>{mode === 'edit' ? '编辑任务模板' : source ? '复制任务模板' : '新建任务模板'}</SheetTitle>
                <SheetDescription>
                    模板定义拼入顺序、素材筛选、输入槽位与输出契约；保存后立即用于当前拼接。
                </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                <section className="grid gap-3 sm:grid-cols-2">
                    <label className="grid gap-1.5 sm:col-span-1">
                        <span className={labelClass}>模板名称</span>
                        <input value={name} className={fieldClass} placeholder="例如：一致性检查"
                               onChange={event => { setDirty(true); setName(event.target.value) }}/>
                    </label>
                    {outputMode === 'text' ? (
                        <label className="grid gap-1.5 sm:col-span-1">
                            <span className={labelClass}>默认文本回填方式（运行时仍可更改）</span>
                            <select value={defaultBackfill.mode} className={selectClass}
                                    onChange={event => changeDefaultBackfill(event.target.value as BackfillDefault['mode'])}>
                                {BACKFILL_MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    ) : (
                        <label className="grid gap-1.5 sm:col-span-1">
                            <span className={labelClass}>JSON 回填目标</span>
                            <select value={jsonTarget || 'world_setting'} className={selectClass}
                                    onChange={event => { setDirty(true); setJsonTarget(event.target.value as JsonImportTarget) }}>
                                {JSON_TARGETS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                    )}
                    <label className="grid gap-1.5 sm:col-span-2">
                        <span className={labelClass}>模板说明</span>
                        <input value={description} className={fieldClass} placeholder="这个任务用来做什么（可选）"
                               onChange={event => { setDirty(true); setDescription(event.target.value) }}/>
                    </label>
                    <div className="grid gap-1.5 sm:col-span-2">
                        <span className={labelClass}>输出模式</span>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" size="sm" variant={outputMode === 'text' ? 'default' : 'outline'}
                                    onClick={() => changeOutputMode('text')}>文本输出</Button>
                            <Button type="button" size="sm" variant={outputMode === 'json' ? 'default' : 'outline'}
                                    onClick={() => changeOutputMode('json')}>
                                <Braces size={14}/>JSON 输出（字段树）
                            </Button>
                        </div>
                        <span className={helperClass}>
                            {outputMode === 'json'
                                ? '组装时会自动追加 JSON 输出契约；生成后可粘贴 JSON 导入素材树。'
                                : '生成结果按纯文本粘贴回来，写入章节、世界观设定或写作方法库。'}
                        </span>
                    </div>
                </section>

                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="type-heading">提示词块（按顺序拼接）</h3>
                        <div className="flex flex-wrap gap-1.5">
                            <Button type="button" variant="outline" size="xs" onClick={() => addBlock('text')}><Plus size={12}/>文本块</Button>
                            <Button type="button" variant="outline" size="xs" onClick={() => addBlock('material')}><Plus size={12}/>素材块</Button>
                            <Button type="button" variant="outline" size="xs" onClick={() => addBlock('input')}><Plus size={12}/>输入块</Button>
                        </div>
                    </div>
                    {blocks.length === 0 && <p className="rounded-md border border-dashed border-line p-4 type-caption text-muted-foreground">至少添加一个提示词块。</p>}
                    {blocks.map((block, index) => (
                        <div key={block.id} className="space-y-3 rounded-md border border-line bg-panel-raised/40 p-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className={badgeClass}>{BLOCK_LABEL[block.type]}</span>
                                <input value={block.title} aria-label="块标题" placeholder="块标题（仅界面显示）"
                                       className={cn(fieldClass, 'h-8 min-w-32 flex-1 py-1 type-caption')}
                                       onChange={event => patchBlock(index, {title: event.target.value})}/>
                                <Button type="button" variant="ghost" size="icon-xs" disabled={index === 0}
                                        onClick={() => moveBlock(index, -1)} aria-label="上移块"><ArrowUp size={13}/></Button>
                                <Button type="button" variant="ghost" size="icon-xs" disabled={index === blocks.length - 1}
                                        onClick={() => moveBlock(index, 1)} aria-label="下移块"><ArrowDown size={13}/></Button>
                                <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeBlock(index)}
                                        aria-label="删除块" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
                                    <Trash2 size={13}/>
                                </Button>
                            </div>

                            {block.type === 'text' && (
                                <label className="grid gap-1.5">
                                    <span className={labelClass}>固定提示词文本</span>
                                    <textarea rows={5} value={block.text} className={textareaClass}
                                              placeholder="写给模型的任务说明、规则或写作要求……"
                                              onChange={event => patchBlock(index, {text: event.target.value})}/>
                                </label>
                            )}

                            {block.type === 'material' && (
                                <>
                                    <label className="grid gap-1.5">
                                        <span className={labelClass}>包装文字（可选，显示在拼入素材之前）</span>
                                        <input value={block.text} className={fieldClass} placeholder="例如：【参考素材】"
                                               onChange={event => patchBlock(index, {text: event.target.value})}/>
                                    </label>
                                    <div className="grid gap-2">
                                        <span className={labelClass}>
                                            接收的素材类型（可多选；不选任何类型 = 兜底接收其余已选素材）
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {kindOptions.map(kind => {
                                                const active = block.kinds.includes(kind)
                                                return <button key={kind} type="button" aria-pressed={active}
                                                               onClick={() => toggleKind(index, block, kind)}
                                                               className={cn('rounded-full border px-2 py-0.5 type-caption transition-colors',
                                                                   active ? 'border-primary/40 bg-primary/15 text-primary' : 'border-line text-muted-foreground hover:text-foreground')}>
                                                    {kind}
                                                </button>
                                            })}
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            <input value={kindInputs[block.id] || ''} placeholder="自定义类型，例如：黄金三章"
                                                   className={cn(fieldClass, 'h-8 min-w-40 flex-1 py-1 type-caption')}
                                                   onChange={event => setKindInputs(prev => ({...prev, [block.id]: event.target.value}))}/>
                                            <Button type="button" variant="outline" size="xs" disabled={!(kindInputs[block.id] || '').trim()}
                                                    onClick={() => {
                                                        const value = (kindInputs[block.id] || '').trim()
                                                        toggleKind(index, block, value)
                                                        setKindInputs(prev => ({...prev, [block.id]: ''}))
                                                    }}>
                                                <Plus size={12}/>添加类型
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            )}

                            {block.type === 'input' && (
                                <>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <label className="grid gap-1.5">
                                            <span className={labelClass}>输入 key（英文字母/数字/下划线）</span>
                                            <input value={block.key} className={fieldClass} placeholder="direction"
                                                   onChange={event => patchBlock(index, {key: event.target.value})}/>
                                        </label>
                                        <label className="grid gap-1.5">
                                            <span className={labelClass}>包装文字（可选，显示在输入内容之前）</span>
                                            <input value={block.text} className={fieldClass} placeholder="例如：【本次续写要求】"
                                                   onChange={event => patchBlock(index, {text: event.target.value})}/>
                                        </label>
                                    </div>
                                    {renderDefaultSource(index, block)}
                                </>
                            )}
                        </div>
                    ))}
                </section>

                {outputMode === 'json' && (
                    <section className="space-y-3">
                        <h3 className="type-heading">JSON 输出字段树</h3>
                        {schema ? (
                            <JsonSchemaEditor schema={schema} onChange={next => { setDirty(true); setSchema(next) }}
                                              titleFieldKey={titleFieldKey}
                                              onTitleFieldKeyChange={key => { setDirty(true); setTitleFieldKey(key) }}/>
                        ) : (
                            <p className="type-caption text-muted-foreground">尚未定义字段树。</p>
                        )}
                    </section>
                )}

                <section className="grid gap-2">
                    <label className="grid gap-1.5">
                        <span className={labelClass}>输出补充指令（可选，拼在所有块之后）</span>
                        <textarea rows={4} value={outputInstruction} className={textareaClass}
                                  placeholder="例如：只输出正文，不要输出解释或标题……"
                                  onChange={event => { setDirty(true); setOutputInstruction(event.target.value) }}/>
                    </label>
                </section>

                {errors.length > 0 && (
                    <div role="alert" className="space-y-1 rounded-md border border-destructive/40 bg-destructive/[0.06] p-3">
                        <p className="type-caption font-medium text-destructive">模板无法保存：</p>
                        <ul className="list-disc space-y-0.5 pl-5 type-caption text-destructive">
                            {errors.map((error, index) => <li key={index}>{error}</li>)}
                        </ul>
                    </div>
                )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4">
                <span className={helperClass}>{dirty ? '有未保存的修改' : '尚未修改'}</span>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={requestClose}>取消</Button>
                    <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
                        {busy ? '保存中…' : mode === 'edit' ? '保存模板' : '创建模板'}
                    </Button>
                </div>
            </footer>
        </SheetContent>
    </Sheet>
}
