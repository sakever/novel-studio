import {Plus, Trash2} from 'lucide-react'
import {Button} from '@/components/ui/button'
import type {JsonFieldNode, JsonFieldType} from '@/lib/prompt-workbench/types'
import {cn} from '@/lib/utils'
import {fieldClass, labelClass, selectClass} from './ui'

type Props = {
    schema: JsonFieldNode
    onChange: (schema: JsonFieldNode) => void
    titleFieldKey: string | null
    onTitleFieldKeyChange: (key: string | null) => void
}

const TYPE_LABELS: Array<[JsonFieldType, string]> = [
    ['string', '短文本 string'],
    ['text', '长文本 text'],
    ['number', '数字 number'],
    ['boolean', '布尔 boolean'],
    ['object', '对象 object'],
    ['array', '数组 array'],
]

const isScalar = (type: JsonFieldType) => type === 'string' || type === 'text' || type === 'number' || type === 'boolean'

function newField(): JsonFieldNode {
    return {key: 'field', label: '新字段', type: 'text', description: '', required: false, children: []}
}

function FieldEditor({field, isRoot, onChange, onRemove}: {
    field: JsonFieldNode
    isRoot: boolean
    onChange: (next: JsonFieldNode) => void
    onRemove?: () => void
}) {
    const changeType = (type: JsonFieldType) => {
        if (type === field.type) return
        let children = field.children
        if (isScalar(type)) children = []
        else if (type === 'object' && children.length === 0) children = [newField()]
        onChange({...field, type, children})
    }

    return <div className="space-y-1.5">
        <div className="flex flex-wrap items-start gap-1.5">
            {!isRoot && (
                <input value={field.key} aria-label="字段 key" placeholder="key"
                       className={cn(fieldClass, 'h-8 w-28 shrink-0 py-1 type-caption')}
                       onChange={event => onChange({...field, key: event.target.value})}/>
            )}
            <input value={field.label} aria-label="字段标签" placeholder="显示标签"
                   className={cn(fieldClass, 'h-8 min-w-28 flex-1 py-1 type-caption')}
                   onChange={event => onChange({...field, label: event.target.value})}/>
            <select value={field.type} aria-label="字段类型"
                    className={cn(selectClass, 'h-8 w-28 shrink-0 py-1 type-caption')}
                    onChange={event => changeType(event.target.value as JsonFieldType)}>
                {(isRoot ? TYPE_LABELS.filter(([type]) => type === 'object' || type === 'array') : TYPE_LABELS)
                    .map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select>
            {!isRoot && (
                <label className="flex h-8 shrink-0 items-center gap-1 type-caption text-muted-foreground">
                    <input type="checkbox" checked={field.required} className="size-3.5 accent-primary"
                           onChange={event => onChange({...field, required: event.target.checked})}/>
                    必填
                </label>
            )}
            {!isRoot && onRemove && (
                <button type="button" onClick={onRemove} aria-label={`删除字段 ${field.label || field.key}`}
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 size={14}/>
                </button>
            )}
        </div>
        {!isRoot && (
            <input value={field.description} aria-label="字段说明" placeholder="字段说明（可选，会写入输出契约）"
                   className={cn(fieldClass, 'h-8 py-1 type-caption')}
                   onChange={event => onChange({...field, description: event.target.value})}/>
        )}
        {!isScalar(field.type) && (
            <div className="ml-2 space-y-2 border-l border-line pl-3">
                {field.children.map((child, index) => (
                    <FieldEditor key={index} field={child} isRoot={false}
                                 onChange={next => onChange({
                                     ...field,
                                     children: field.children.map((item, itemIndex) => itemIndex === index ? next : item),
                                 })}
                                 onRemove={() => onChange({
                                     ...field,
                                     children: field.children.filter((_, itemIndex) => itemIndex !== index),
                                 })}/>
                ))}
                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="xs" onClick={() => onChange({...field, children: [...field.children, newField()]})}>
                        <Plus size={12}/>添加子字段
                    </Button>
                    {field.type === 'array' && field.children.length === 0 && (
                        <span className="type-caption text-muted-foreground">数组没有子字段时按标量数组处理</span>
                    )}
                </div>
            </div>
        )}
    </div>
}

/** JSON 输出字段树编辑器：key、标签、类型、必填、说明与嵌套子字段。 */
export default function JsonSchemaEditor({schema, onChange, titleFieldKey, onTitleFieldKeyChange}: Props) {
    const stringFields = schema.children.filter(field => field.type === 'string' || field.type === 'text')
    const configuredExists = titleFieldKey ? schema.children.some(field => field.key === titleFieldKey) : false

    return <div className="space-y-3">
        <div className="rounded-md border border-line bg-panel-raised/40 p-3">
            <FieldEditor field={schema} isRoot onChange={onChange}/>
        </div>
        <div className="grid gap-1.5 rounded-md border border-line bg-panel-raised/40 p-3">
            <span className={labelClass}>节点标题字段（回填 JSON 时用作根节点/数组元素的标题）</span>
            <select value={titleFieldKey && configuredExists ? titleFieldKey : ''}
                    className={selectClass}
                    onChange={event => onTitleFieldKeyChange(event.target.value || null)}>
                <option value="">自动推断（name / title / 首个文本字段）</option>
                {stringFields.map(field => (
                    <option key={field.key || field.label} value={field.key}>
                        {field.label || field.key}（{field.key}）
                    </option>
                ))}
                {titleFieldKey && !configuredExists && (
                    <option value={titleFieldKey}>{titleFieldKey}（当前字段树中不存在）</option>
                )}
            </select>
            <span className="type-caption text-muted-foreground">
                标题字段的值会成为生成节点的标题，并且不会重复生成子节点。
            </span>
        </div>
    </div>
}
