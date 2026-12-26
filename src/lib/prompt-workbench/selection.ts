import type {MaterialNode, SelectionMap} from './types'

export type EffectiveState = 'include' | 'exclude'
export type TriState = 'checked' | 'partial' | 'unchecked'

const bySiblingOrder = (a: MaterialNode, b: MaterialNode) =>
    (a.sort_order - b.sort_order)
    || a.created_at.localeCompare(b.created_at)
    || a.id.localeCompare(b.id)

export function indexNodes(nodes: MaterialNode[]): Map<string, MaterialNode> {
    return new Map(nodes.map(node => [node.id, node]))
}

export function childrenByParent(nodes: MaterialNode[]): Map<string | null, MaterialNode[]> {
    const ids = new Set(nodes.map(node => node.id))
    const children = new Map<string | null, MaterialNode[]>()
    for (const node of nodes) {
        const parent = node.parent_id && ids.has(node.parent_id) ? node.parent_id : null
        const bucket = children.get(parent)
        if (bucket) bucket.push(node)
        else children.set(parent, [node])
    }
    for (const bucket of children.values()) bucket.sort(bySiblingOrder)
    return children
}

/** 先序展开整棵树；父节点缺失的孤儿节点视作根节点；不遗漏环中的节点。 */
export function getPreorder(nodes: MaterialNode[]): MaterialNode[] {
    const children = childrenByParent(nodes)
    const ordered: MaterialNode[] = []
    const visited = new Set<string>()
    const visit = (node: MaterialNode) => {
        if (visited.has(node.id)) return
        visited.add(node.id)
        ordered.push(node)
        for (const child of children.get(node.id) || []) visit(child)
    }
    for (const root of children.get(null) || []) visit(root)
    // 容错：环中的节点或异常数据仍按稳定顺序追加
    for (const node of [...nodes].sort(bySiblingOrder)) visit(node)
    return ordered
}

export function getNodePath(nodes: MaterialNode[], nodeId: string): string {
    const map = indexNodes(nodes)
    const titles: string[] = []
    const visited = new Set<string>()
    let current = map.get(nodeId)
    while (current && !visited.has(current.id)) {
        visited.add(current.id)
        titles.push(current.title || '（未命名）')
        current = current.parent_id ? map.get(current.parent_id) : undefined
    }
    return titles.reverse().join(' / ')
}

export function getDescendantIds(nodes: MaterialNode[], nodeId: string): string[] {
    const children = childrenByParent(nodes)
    const result: string[] = []
    const visited = new Set<string>([nodeId])
    const walk = (id: string) => {
        for (const child of children.get(id) || []) {
            if (visited.has(child.id)) continue
            visited.add(child.id)
            result.push(child.id)
            walk(child.id)
        }
    }
    walk(nodeId)
    return result
}

export function computeEffectiveSelection(
    nodes: MaterialNode[],
    selection: SelectionMap,
): {
    effective: Record<string, EffectiveState>
    triState: Record<string, TriState>
    ordered: MaterialNode[]
} {
    const ordered = getPreorder(nodes)
    const children = childrenByParent(nodes)
    const effective: Record<string, EffectiveState> = {}
    for (const node of ordered) {
        const explicit = selection[node.id]
        const parent = node.parent_id ? effective[node.parent_id] : undefined
        effective[node.id] = explicit || parent || 'exclude'
    }

    const hasIncluded: Record<string, boolean> = {}
    const allIncluded: Record<string, boolean> = {}
    for (let index = ordered.length - 1; index >= 0; index--) {
        const node = ordered[index]
        let has = effective[node.id] === 'include'
        let all = effective[node.id] === 'include'
        for (const child of children.get(node.id) || []) {
            has = has || Boolean(hasIncluded[child.id])
            all = all && Boolean(allIncluded[child.id])
        }
        hasIncluded[node.id] = has
        allIncluded[node.id] = all
    }

    const triState: Record<string, TriState> = {}
    for (const node of ordered) {
        if (allIncluded[node.id]) triState[node.id] = 'checked'
        else if (hasIncluded[node.id]) triState[node.id] = 'partial'
        else triState[node.id] = 'unchecked'
    }
    return {effective, triState, ordered}
}

/** 切换某个节点的包含状态，并清空其子孙的显式覆盖，避免旧例外残留。 */
export function toggleSelection(
    nodes: MaterialNode[],
    selection: SelectionMap,
    nodeId: string,
    include: boolean,
): SelectionMap {
    const next: SelectionMap = {...selection}
    for (const id of getDescendantIds(nodes, nodeId)) delete next[id]
    next[nodeId] = include ? 'include' : 'exclude'
    return next
}

export function pruneSelection(nodes: MaterialNode[], selection: SelectionMap): SelectionMap {
    const ids = new Set(nodes.map(node => node.id))
    const next: SelectionMap = {}
    for (const [id, value] of Object.entries(selection)) {
        if (ids.has(id) && (value === 'include' || value === 'exclude')) next[id] = value
    }
    return next
}
