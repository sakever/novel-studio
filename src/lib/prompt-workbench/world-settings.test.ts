import test from 'node:test'
import assert from 'node:assert/strict'
import {
    markdownToWorldSettingForest, orderWorldSettings, worldCategoryMeta, worldSettingsToMarkdown, WORLD_SETTING_CATEGORIES,
} from '../world-settings'

test('markdownToWorldSettingForest 无标题文本生成默认条目，空文本不生成条目', () => {
    assert.deepEqual(markdownToWorldSettingForest('basic', '  '), [])
    const forest = markdownToWorldSettingForest('rules', '只有一段总览')
    assert.equal(forest.length, 1)
    assert.equal(forest[0].title, '世界观总览')
    assert.equal(forest[0].content, '只有一段总览')
    assert.deepEqual(forest[0].children, [])
})

test('markdownToWorldSettingForest 把总览与多级 Markdown 标题拆成条目树', () => {
    const forest = markdownToWorldSettingForest('rules', '开场提示\n\n## 天文\n双月同轨\n\n### 历法\n以双月纪年\n\n## 地理\n山川')
    assert.deepEqual(forest.map(node => node.title), ['世界观总览', '天文', '地理'])
    assert.equal(forest[0].content, '开场提示')
    assert.equal(forest[1].children[0].title, '历法')
    assert.equal(forest[1].children[0].content, '以双月纪年')
    assert.equal(forest[2].children.length, 0)
})

test('orderWorldSettings 按父子关系与排序号展开树', () => {
    const rows = [
        {id: 'b', category: 'rules' as const, parent_id: null, title: '地理', content: '', sort_order: 1},
        {id: 'a', category: 'rules' as const, parent_id: null, title: '天文', content: '', sort_order: 0},
        {id: 'a1', category: 'rules' as const, parent_id: 'a', title: '历法', content: '', sort_order: 0},
        {id: 'basic', category: 'basic' as const, parent_id: null, title: '简介', content: '', sort_order: 0},
    ]
    const ordered = orderWorldSettings(rows, 'rules')
    assert.deepEqual(ordered.map(row => [row.id, row.depth]), [['a', 0], ['a1', 1], ['b', 0]])
    assert.deepEqual(orderWorldSettings(rows, 'basic').map(row => row.id), ['basic'])
})

test('worldSettingsToMarkdown 还原层级标题并跳过空分类', () => {
    const rows = [
        {id: 'a', category: 'rules' as const, parent_id: null, title: '天文', content: '双月同轨', sort_order: 0},
        {id: 'a1', category: 'rules' as const, parent_id: 'a', title: '历法', content: '以双月纪年', sort_order: 0},
        {id: 's', category: 'style' as const, parent_id: null, title: '文风', content: '克制', sort_order: 0},
    ]
    const rules = worldSettingsToMarkdown(rows, 'rules')
    assert.equal(rules, '## 天文\n\n双月同轨\n\n### 历法\n\n以双月纪年')
    assert.equal(worldSettingsToMarkdown(rows, 'outline'), '')
    assert.equal(worldSettingsToMarkdown(rows, 'style'), '## 文风\n\n克制')
})

test('分类常量覆盖四类并带素材树 kind', () => {
    assert.deepEqual(WORLD_SETTING_CATEGORIES.map(item => item.key), ['basic', 'rules', 'outline', 'style'])
    assert.equal(worldCategoryMeta('style').kind, '文风')
    assert.equal(worldCategoryMeta('unknown').key, 'rules')
})
