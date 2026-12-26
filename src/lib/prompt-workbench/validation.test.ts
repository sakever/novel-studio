import test from 'node:test'
import assert from 'node:assert/strict'
import {DEFAULT_PROMPT_TEMPLATES} from './defaults'
import {parseTemplateInput} from './validation'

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

test('旧版默认回填方式兼容映射到现有来源', () => {
    const legacyNewNode = parseTemplateInput({
        name: '旧模板', output_mode: 'text',
        blocks: [{id: 'a', type: 'text', title: '', text: 'hello'}],
        default_backfill: {mode: 'new_node', parentId: null, kind: '背景'},
    })
    assert.equal(legacyNewNode.ok, true)
    if (legacyNewNode.ok) assert.deepEqual(legacyNewNode.value.default_backfill, {mode: 'new_world_setting'})

    const legacyNodeReplace = parseTemplateInput({
        name: '旧模板', output_mode: 'text',
        blocks: [{id: 'a', type: 'text', title: '', text: 'hello'}],
        default_backfill: {mode: 'node_content_replace', nodeId: 'mat_x'},
    })
    assert.equal(legacyNodeReplace.ok, true)
    if (legacyNodeReplace.ok) assert.deepEqual(legacyNodeReplace.value.default_backfill, {mode: 'none'})
})

test('JSON 模板校验字段树、重复 key、标题字段与回填目标', () => {
    const block = {id: 'a', type: 'text', title: '', text: 'hello'}
    const schema = {
        key: 'item', label: '人物', type: 'object', description: '', required: false,
        children: [{key: 'name', label: '姓名', type: 'string', description: '', required: true, children: []}],
    }
    const missingSchema = parseTemplateInput({name: 'x', output_mode: 'json', blocks: [block], json_target: 'character'})
    assert.equal(missingSchema.ok, false)

    const missingTarget = parseTemplateInput({name: 'x', output_mode: 'json', blocks: [block], schema})
    assert.equal(missingTarget.ok, false)
    if (!missingTarget.ok) assert.ok(missingTarget.errors.some(error => error.includes('回填目标')))

    const valid = parseTemplateInput({name: 'x', output_mode: 'json', blocks: [block], schema, json_target: 'character', title_field_key: 'name'})
    assert.equal(valid.ok, true)
    if (valid.ok) assert.equal(valid.value.json_target, 'character')

    const duplicateKeys = parseTemplateInput({
        name: 'x', output_mode: 'json', blocks: [block], json_target: 'world_setting',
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
        name: 'x', output_mode: 'json', blocks: [block], json_target: 'world_setting',
        schema: {
            key: 'item', label: '人物', type: 'object', description: '', required: false,
            children: [{key: 'age', label: '年龄', type: 'number', description: '', required: false, children: []}],
        },
        title_field_key: 'age',
    })
    assert.equal(badTitle.ok, false)
})
