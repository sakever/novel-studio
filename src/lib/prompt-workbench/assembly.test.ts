import test from 'node:test'
import assert from 'node:assert/strict'
import type {Chapter} from '../types'
import type {MaterialNode, PromptTemplate} from './types'
import {buildPrompt, renderJsonContract} from './assembly'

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

const chapter: Chapter = {
    id: 'c1', project_id: 'p1', number: 1, title: '第一章', outline: '章纲内容',
    body: '已有正文内容', summary: '', status: 'draft', word_count: 6,
    updated_at: '2026-01-01T00:00:00.000Z',
}

const template = (overrides: Partial<PromptTemplate> = {}): PromptTemplate => ({
    id: 't1', project_id: 'p1', builtin_key: null, name: '测试模板', description: '',
    output_mode: 'text',
    blocks: [
        {id: 'role', type: 'text', title: '规范', text: '请写作。'},
        {id: 'existing', type: 'input', title: '已有正文', text: '【已有正文】', key: 'body', defaultSource: {type: 'chapter', chapterId: 'current', field: 'body'}},
        {id: 'direction', type: 'input', title: '要求', text: '【要求】', key: 'direction', defaultSource: {type: 'custom'}},
        {id: 'methods', type: 'material', title: '方法', text: '【方法】', kinds: ['示例']},
        {id: 'materials', type: 'material', title: '素材', text: '【素材】', kinds: []},
    ],
    schema: null, title_field_key: null, output_instruction: '只输出正文。',
    default_backfill: {mode: 'none'}, json_target: null, sort_order: 0,
    created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
})

test('组装顺序、子树排除、素材块首匹配与来源清单', () => {
    const nodes = [
        node('bg', null, {title: '背景', content: '世界背景', sort_order: 0}),
        node('place', 'bg', {title: '场地', content: '场地说明'}),
        node('yard', 'place', {title: '后院', content: '后院细节', sort_order: 0}),
        node('hall', 'place', {title: '前厅', content: '前厅细节', sort_order: 1}),
        node('tip', null, {title: '节奏示例', kind: '示例', content: '短句推进', sort_order: 1}),
    ]
    const result = buildPrompt({
        nodes,
        template: template(),
        selection: {bg: 'include', yard: 'exclude', tip: 'include'},
        inputs: {direction: {source: {type: 'custom'}, customText: '让节奏更紧凑'}},
        chapters: [chapter],
        currentChapterId: 'c1',
    })

    assert.equal(result.unmatchedNodeIds.length, 0)
    assert.equal(result.stats.includedNodes, 4)
    assert.deepEqual(result.entries.map(entry => entry.blockType), [
        'text', 'input', 'input', 'material', 'material', 'output-instruction',
    ])
    const prompt = result.prompt
    assert.ok(prompt.indexOf('请写作。') < prompt.indexOf('【已有正文】'))
    assert.ok(prompt.indexOf('【已有正文】') < prompt.indexOf('【要求】'))
    assert.ok(prompt.indexOf('【要求】') < prompt.indexOf('【方法】'))
    assert.ok(prompt.indexOf('【方法】') < prompt.indexOf('【素材】'))
    assert.ok(prompt.includes('### 节奏示例') || prompt.includes('## 节奏示例'))
    assert.ok(prompt.includes('## 背景\n世界背景'))
    assert.ok(prompt.includes('### 场地\n场地说明'))
    assert.ok(prompt.includes('#### 前厅\n前厅细节'))
    assert.ok(!prompt.includes('后院细节'))
    assert.ok(prompt.includes('让节奏更紧凑'))
    assert.ok(prompt.endsWith('只输出正文。'))

    const materialEntry = result.entries.find(entry => entry.blockId === 'materials')
    assert.ok(materialEntry?.sources?.some(source => source.path === '背景 / 场地'))
    assert.ok(!materialEntry?.sources?.some(source => source.path.includes('后院')))
    assert.equal(result.warnings.some(warning => warning.code === 'material_unmatched'), false)
})

test('素材块按渲染根自身 kind 匹配，混合文件夹不因后代命中被整块归类', () => {
    const nodes = [
        node('world', null, {title: '世界观设定', kind: '设定', content: '', sort_order: 0}),
        node('style', 'world', {title: '文风档案', kind: '文风', content: '克制克制', sort_order: 0}),
        node('bible', 'world', {title: '世界观规则', kind: '背景', content: '规则内容', sort_order: 1}),
    ]
    const tpl = template({
        blocks: [
            {id: 'methods', type: 'material', title: '方法', text: '【方法】', kinds: ['文风']},
            {id: 'materials', type: 'material', title: '素材', text: '【素材】', kinds: []},
        ],
    })
    const result = buildPrompt({
        nodes, template: tpl, selection: {world: 'include'}, inputs: {},
        chapters: [chapter], currentChapterId: 'c1',
    })
    const methods = result.entries.find(entry => entry.blockId === 'methods')
    const materials = result.entries.find(entry => entry.blockId === 'materials')
    assert.equal(methods?.included, false)
    assert.equal(materials?.included, true)
    assert.ok(materials?.sources?.some(source => source.nodeId === 'style' && source.path === '世界观设定 / 文风档案'))
    assert.ok(result.prompt.indexOf('【方法】') === -1)
    assert.ok(result.prompt.indexOf('【素材】') < result.prompt.indexOf('## 世界观设定'))

    const split = buildPrompt({
        nodes, template: tpl, selection: {style: 'include', bible: 'include'}, inputs: {},
        chapters: [chapter], currentChapterId: 'c1',
    })
    assert.ok(split.entries.find(entry => entry.blockId === 'methods')?.sources?.some(source => source.nodeId === 'style'))
    assert.ok(split.entries.find(entry => entry.blockId === 'materials')?.sources?.some(source => source.nodeId === 'bible'))
})

test('无兜底块时未命中素材进入未拼入警告，空输入与空文本块给出警告', () => {
    const nodes = [node('bg', null, {title: '背景'})]
    const tpl = template({
        blocks: [
            {id: 'role', type: 'text', title: '规范', text: '   '},
            {id: 'body', type: 'input', title: '正文', text: '【正文】', key: 'body', defaultSource: {type: 'custom'}},
            {id: 'only-method', type: 'material', title: '方法', text: '【方法】', kinds: ['示例']},
        ],
    })
    const result = buildPrompt({
        nodes,
        template: tpl,
        selection: {bg: 'include'},
        inputs: {},
        chapters: [chapter],
        currentChapterId: 'c1',
    })
    assert.deepEqual(result.unmatchedNodeIds, ['bg'])
    assert.ok(result.warnings.some(warning => warning.code === 'material_unmatched'))
    assert.ok(result.warnings.some(warning => warning.code === 'empty_text_block'))
    assert.ok(result.warnings.some(warning => warning.code === 'empty_input'))
    assert.equal(result.prompt, '只输出正文。')
})

test('previous 章节引用按当前章节定位上一章，无上一章时给出缺失警告', () => {
    const second: Chapter = {...chapter, id: 'c2', number: 3, title: '第三章', body: '第三章正文', outline: '第三章章纲'}
    const tpl = template({
        blocks: [
            {id: 'body', type: 'input', title: '上一章', text: '【上一章】', key: 'prev', defaultSource: {type: 'chapter', chapterId: 'previous', field: 'body'}},
            {id: 'outline', type: 'input', title: '上一章章纲', text: '【上一章章纲】', key: 'prev_outline', defaultSource: {type: 'chapter', chapterId: 'previous', field: 'outline'}},
        ],
        output_instruction: '',
    })
    const found = buildPrompt({
        nodes: [], template: tpl, selection: {}, inputs: {},
        chapters: [chapter, second], currentChapterId: 'c2',
    })
    assert.ok(found.prompt.includes('【上一章】\n\n已有正文内容'))
    assert.ok(found.prompt.includes('【上一章章纲】\n\n章纲内容'))

    const missing = buildPrompt({
        nodes: [], template: tpl, selection: {}, inputs: {},
        chapters: [chapter], currentChapterId: 'c1',
    })
    assert.ok(missing.warnings.some(warning => warning.code === 'input_missing' && warning.message.includes('没有上一章')))
    assert.equal(missing.prompt, '')
})

test('输入来源缺失给出警告，JSON 模板最后追加契约', () => {
    const tpl = template({
        output_mode: 'json',
        blocks: [
            {id: 'body', type: 'input', title: '正文', text: '【正文】', key: 'body', defaultSource: {type: 'chapter', chapterId: 'current', field: 'body'}},
        ],
        schema: {
            key: 'item', label: '人物', type: 'object', description: '', required: false,
            children: [{key: 'name', label: '姓名', type: 'string', description: '姓名', required: true, children: []}],
        },
        title_field_key: 'name',
        output_instruction: '不要输出 null。',
    })
    const withChapter = buildPrompt({
        nodes: [], template: tpl, selection: {}, inputs: {},
        chapters: [chapter], currentChapterId: 'c1',
    })
    assert.ok(withChapter.prompt.includes('已有正文内容'))
    assert.equal(withChapter.entries.at(-1)?.blockType, 'output-contract')
    assert.ok(withChapter.prompt.endsWith(renderJsonContract(tpl.schema as NonNullable<PromptTemplate['schema']>, 'name').trim()))

    const missing = buildPrompt({
        nodes: [], template: tpl, selection: {}, inputs: {},
        chapters: [], currentChapterId: null,
    })
    assert.ok(missing.warnings.some(warning => warning.code === 'input_missing'))
    assert.ok(missing.prompt.includes('只输出一个 JSON 对象'))
})
