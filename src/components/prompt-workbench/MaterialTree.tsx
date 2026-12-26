import {useEffect, useMemo, useRef, useState} from 'react'
import {ChevronDown, ChevronRight, ExternalLink, ListTree, Search} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import type {ViewKey} from '@/lib/types'
import type {MaterialNode, SelectionMap} from '@/lib/prompt-workbench/types'
import {childrenByParent, computeEffectiveSelection, indexNodes} from '@/lib/prompt-workbench/selection'
import type {TriState} from '@/lib/prompt-workbench/selection'
import {cn} from '@/lib/utils'
import {badgeClass, fieldClass, iconButtonClass, panelTitleClass} from './ui'

type Props = {
    nodes: MaterialNode[]
    selection: SelectionMap
    highlightIds?: string[]
    onToggle: (nodeId: string, include: boolean) => void
    onOpenSource: (view: ViewKey) => void
}

const SOURCE_ENTRIES: Array<[ViewKey, string]> = [
    ['world', '世界观设定'],
    ['characters', '人物与实体'],
    ['memory', '记忆中心'],
    ['methodology', '写作方法库'],
]

function TreeCheckbox({state, label, onChange}: {
    state: TriState
    label: string
    onChange: (include: boolean) => void
}) {
    const ref = useRef<HTMLInputElement>(null)
    useEffect(() => {
        if (ref.current) ref.current.indeterminate = state === 'partial'
    }, [state])
    return <input
        ref={ref}
        type="checkbox"
        checked={state === 'checked'}
        onChange={event => onChange(event.target.checked)}
        aria-label={`${label}：${state === 'checked' ? '已包含' : state === 'partial' ? '部分包含' : '未包含'}`}
        aria-checked={state === 'partial' ? 'mixed' : state === 'checked'}
        className="size-4 shrink-0 cursor-pointer accent-primary"/>
}

/**
 * 项目素材树（只读派生视图）：内容来自世界观设定、人物与实体、记忆中心、写作方法库，
 * 勾选结果只影响当前提示词拼接，不回写或复制来源数据。
 */
export default function MaterialTree(p: Props) {
    const {nodes, selection} = p
    const [search, setSearch] = useState('')
    const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
    const query = search.trim().toLowerCase()

    const nodesById = useMemo(() => indexNodes(nodes), [nodes])
    const children = useMemo(() => childrenByParent(nodes), [nodes])
    const roots = useMemo(() => children.get(null) || [], [children])
    const {triState} = useMemo(() => computeEffectiveSelection(nodes, selection), [nodes, selection])

    const matches = useMemo(() => {
        if (!query) return null
        const cache = new Map<string, boolean>()
        const visit = (id: string): boolean => {
            if (cache.has(id)) return cache.get(id) as boolean
            const node = nodesById.get(id)
            let matched = !!node && (node.title.toLowerCase().includes(query) || node.content.toLowerCase().includes(query))
            for (const child of children.get(id) || []) {
                if (visit(child.id)) matched = true
            }
            cache.set(id, matched)
            return matched
        }
        for (const root of roots) visit(root.id)
        return cache
    }, [query, nodesById, children, roots])

    useEffect(() => {
        if (!p.highlightIds?.length) return
        const parentById = new Map(nodes.map(node => [node.id, node.parent_id]))
        setExpanded(prev => {
            const next = new Set(prev)
            for (const id of p.highlightIds || []) {
                let current = parentById.get(id)
                const seen = new Set<string>()
                while (current && !seen.has(current)) {
                    seen.add(current)
                    next.add(current)
                    current = parentById.get(current)
                }
            }
            return next
        })
    }, [p.highlightIds, nodes])

    const toggleExpanded = (id: string) => {
        setExpanded(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const renderNode = (node: MaterialNode, depth: number): React.ReactNode => {
        if (matches && !matches.get(node.id)) return null
        const kids = children.get(node.id) || []
        const hasChildren = kids.length > 0
        const isExpanded = query ? true : expanded.has(node.id)
        const highlighted = p.highlightIds?.includes(node.id)
        const source = node.source
        const openSource = () => source && p.onOpenSource(source.view)
        return <div key={node.id} role="treeitem" aria-expanded={hasChildren ? isExpanded : undefined}>
            <div
                className={cn('group flex items-center gap-1 rounded-sm py-1.5 pr-1.5 transition-colors hover:bg-primary/[0.06]',
                    highlighted && 'bg-primary/10')}
                style={{paddingLeft: `${depth * 14 + 4}px`}}>
                {hasChildren ? (
                    <button type="button" className={iconButtonClass} onClick={() => toggleExpanded(node.id)}
                            aria-label={isExpanded ? `收起 ${node.title}` : `展开 ${node.title}`}>
                        {isExpanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
                    </button>
                ) : <span className="inline-block size-7 shrink-0"/>}
                <TreeCheckbox state={triState[node.id] || 'unchecked'} label={node.title}
                              onChange={include => p.onToggle(node.id, include)}/>
                <span className={cn(badgeClass, 'max-w-16 truncate')}>{node.kind}</span>
                <button type="button"
                        className="min-w-0 flex-1 truncate text-left type-body text-foreground/90 hover:text-primary"
                        title={hasChildren ? `${node.title}（点击${isExpanded ? '收起' : '展开'}）` : (source?.label || node.title)}
                        onClick={() => hasChildren ? toggleExpanded(node.id) : openSource()}>
                    {node.title || '（未命名）'}
                </button>
                {hasChildren && <span className="shrink-0 type-caption text-muted-foreground">{kids.length}</span>}
                {source && (
                    <button type="button" className={cn(iconButtonClass, 'opacity-70 group-hover:opacity-100')}
                            onClick={openSource} aria-label={`打开来源页面：${source.label}`} title={source.label}>
                        <ExternalLink size={13}/>
                    </button>
                )}
            </div>
            {hasChildren && isExpanded && (
                <div role="group">{kids.map(child => renderNode(child, depth + 1))}</div>
            )}
        </div>
    }

    const visibleRoots = matches ? roots.filter(root => matches.get(root.id)) : roots

    return <section className="wb-panel flex h-full min-h-0 flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <h2 className={panelTitleClass}><ListTree size={15} className="text-primary"/>素材树</h2>
            <span className="type-caption text-muted-foreground">
                {nodes.length > 0 ? `${nodes.length} 个节点 · 自动同步` : '来自现有资料'}
            </span>
        </header>
        <div className="border-b border-line px-3 py-2">
            <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"/>
                <input value={search} onChange={event => setSearch(event.target.value)}
                       placeholder="搜索标题或正文" aria-label="搜索素材树"
                       className={cn(fieldClass, 'h-8 py-1 pl-8 type-caption')}/>
            </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-2">
            {nodes.length === 0 ? (
                <Empty className="border-0 p-4 md:p-4">
                    <EmptyHeader>
                        <EmptyMedia variant="icon"><ListTree size={18}/></EmptyMedia>
                        <EmptyTitle className="type-heading">暂无可用素材</EmptyTitle>
                        <EmptyDescription className="type-caption">
                            世界观设定、人物与实体、记忆中心、写作方法库中已有的内容会自动出现在这里，无需重复维护；也可以不建素材，直接在拼接台填写输入。
                        </EmptyDescription>
                    </EmptyHeader>
                    <div className="flex flex-wrap justify-center gap-1.5 px-2">
                        {SOURCE_ENTRIES.map(([view, label]) => (
                            <Button key={view} type="button" variant="outline" size="xs" onClick={() => p.onOpenSource(view)}>
                                {label}
                            </Button>
                        ))}
                    </div>
                </Empty>
            ) : visibleRoots.length === 0 ? (
                <p className="px-3 py-8 text-center type-caption text-muted-foreground">没有匹配「{search.trim()}」的素材节点</p>
            ) : (
                <div role="tree" aria-label="素材树">{visibleRoots.map(root => renderNode(root, 0))}</div>
            )}
        </div>
    </section>
}
