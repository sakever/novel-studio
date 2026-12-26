import test from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT_PROMPT_TEMPLATES} from './defaults'
import {parseMaterialNodeDrafts, parseTemplateInput} from './validation'

test('全部内置模板通过模板校验', () => {
    for (const seed of DEFAULT_PROMPT_TEMPLATES) {
        const {builtinKey: _builtinKey, sortOrder: _sortOrder, ...input} = seed
        const parsed = parseTemplateInput(input)
        assert.equal(parsed.ok, true, parsed.ok ? '' : `${seed.name}: ${parsed.errors.join('；')}`)
    }
})

test('模板校验拒绝重复输入 key、空块列表与非法默认回填', () => {
    const base = {
        name: '自定义任务',
        output_mode: 'text',
        blocks: [
            {id: 'a', type: 'input', title: 'A', text: '', key: 'same', defaultSource: {type: 'custom'}},
            {id: 'b', type: 'input', title: 'B', text: '', key: 'same', defaultSource: {type: 'custom'}},
        ],
    }
    const duplicate = parseTemplateInput(base)
    assert.equal(duplicate.ok, false)
    if (!duplicate.ok) assert.ok(duplicate.errors.some(error => error.includes('key 重复')))

    const empty = parseTemplateInput({...base, blocks: []})
    assert.equal(empty.ok, false)

    const badBackfill = parseTemplateInput({
        name: 'x', output_mode: 'text',
        blocks: [{id: 'a', type: 'text', title: '', text: 'hello'}],
        default_backfill: {mode: 'unknown'},
    })
    assert.equal(badBackfill.ok, false)
})

test('JSON 模板校验字段树、重复 key 与标题字段', () => {
    const block = {id: 'a', type: 'text', title: '', text: 'hello'}
    const missingSchema = parseTemplateInput({name: 'x', output_mode: 'json', blocks: [block]})
    assert.equal(missingSchema.ok, false)

    const duplicateKeys = parseTemplateInput({
        name: 'x', output_mode: 'json', blocks: [block],
        schema: {
            key: 'item', label: '人物', type: 'object', description: '', required: false,
            children: [
                {key: 'name', label: '姓名', type: 'string', description: '', required: true, children: []},
                {key: 'name', label: '重复', type: 'text', description: '', required: false, children: []},
            ],
        },
    })
    assert.equal(duplicateKeys.ok, false)

    const badTitle = parseTemplateInput({
        name: 'x', output_mode: 'json', blocks: [block],
        schema: {
            key: 'item', label: '人物', type: 'object', description: '', required: false,
            children: [{key: 'age', label: '年龄', type: 'number', description: '', required: false, children: []}],
        },
        title_field_key: 'age',
    })
    assert.equal(badTitle.ok, false)
})

test('素材节点草稿校验标题、总节点数与嵌套深度', () => {
    const ok = parseMaterialNodeDrafts([{title: '背景', kind: '  ', content: '内容', children: [{title: '后院'}]}])
    assert.equal(ok.ok, true)
    if (ok.ok) {
        assert.equal(ok.value.count, 2)
        assert.equal(ok.value.nodes[0].kind, '其他')
    }

    const missingTitle = parseMaterialNodeDrafts([{title: ' ', content: ''}])
    assert.equal(missingTitle.ok, false)

    const deep = parseMaterialNodeDrafts([{
        title: '1', children: [{title: '2', children: [{title: '3'}]}],
    }], 0, {maxDepth: 2})
    assert.equal(deep.ok, false)

    const tooMany = parseMaterialNodeDrafts([{title: '1', children: [{title: '2'}, {title: '3'}]}], 0, {maxNodes: 2})
    assert.equal(tooMany.ok, false)
})
