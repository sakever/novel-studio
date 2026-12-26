import test from 'node:test'
import assert from 'node:assert/strict'
import type {MaterialNode, SelectionMap} from './types'
import {
    computeEffectiveSelection,
    getDescendantIds,
    getNodePath,
    pruneSelection,
    toggleSelection,
} from './selection'

const node = (id: string, parent: string | null, overrides: Partial<MaterialNode> = {}): MaterialNode => ({
    id,
    project_id: 'p1',
    parent_id: parent,
    kind: '背景',
    title: id,
    content: `内容-${id}`,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
})

test('选择继承：父节点包含时子树包含，子级排除覆盖继承', () => {
    const nodes = [
        node('bg', null, {sort_order: 0}),
        node('place', 'bg', {sort_order: 0}),
        node('yard', 'place', {sort_order: 0}),
        node('hall', 'place', {sort_order: 1}),
    ]
    const selection: SelectionMap = {bg: 'include', yard: 'exclude'}
    const result = computeEffectiveSelection(nodes, selection)
    assert.equal(result.effective.bg, 'include')
    assert.equal(result.effective.place, 'include')
    assert.equal(result.effective.yard, 'exclude')
    assert.equal(result.effective.hall, 'include')
    assert.equal(result.triState.bg, 'partial')
    assert.equal(result.triState.place, 'partial')
    assert.equal(result.triState.yard, 'unchecked')
    assert.equal(result.triState.hall, 'checked')
})

test('未包含父节点下单独勾选子节点：父级为部分选中', () => {
    const nodes = [node('bg', null), node('child', 'bg')]
    const result = computeEffectiveSelection(nodes, {child: 'include'})
    assert.equal(result.effective.bg, 'exclude')
    assert.equal(result.effective.child, 'include')
    assert.equal(result.triState.bg, 'partial')
    assert.equal(result.triState.child, 'checked')
})

test('切换节点会清除后代覆盖，避免旧例外残留', () => {
    const nodes = [node('bg', null), node('place', 'bg'), node('yard', 'place')]
    const before: SelectionMap = {bg: 'include', place: 'exclude'}
    assert.deepEqual(getDescendantIds(nodes, 'bg').sort(), ['place', 'yard'])
    const after = toggleSelection(nodes, before, 'bg', true)
    assert.deepEqual(after, {bg: 'include'})
    const result = computeEffectiveSelection(nodes, after)
    assert.equal(result.effective.yard, 'include')
    assert.equal(result.triState.bg, 'checked')
})

test('pruneSelection 移除不存在的节点，路径按祖先顺序拼接', () => {
    const nodes = [node('bg', null, {title: '背景'}), node('yard', 'bg', {title: '后院'})]
    assert.deepEqual(pruneSelection(nodes, {bg: 'include', ghost: 'include'}), {bg: 'include'})
    assert.equal(getNodePath(nodes, 'yard'), '背景 / 后院')
})
