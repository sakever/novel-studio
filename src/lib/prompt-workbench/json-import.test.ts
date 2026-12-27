import test from 'node:test'
import assert from 'node:assert/strict'
import type {JsonFieldNode} from './types'
import {
    buildImportPlan,
    characterDraftsFromPlan,
    countPlanNodes,
    extractJson,
    inferTitleFieldKey,
    validateJsonValue,
    worldSectionsFromPlan,
    worldSettingDraftsFromPlan,
} from './json-import'

const characterSchema: JsonFieldNode = {
    key: 'character', label: '人物', type: 'array', description: '', required: false,
    children: [
        {key: 'name', label: '姓名', type: 'string', description: '', required: true, children: []},
        {key: 'role', label: '身份定位', type: 'string', description: '', required: true, children: []},
        {key: 'background', label: '背景', type: 'text', description: '', required: false, children: []},
        {key: 'tags', label: '标签', type: 'array', description: '', required: false, children: []},
        {
            key: 'relations', label: '关系', type: 'array', description: '', required: false,
            children: [
                {key: 'name', label: '对象', type: 'string', description: '', required: true, children: []},
                {key: 'note', label: '说明', type: 'text', description: '', required: false, children: []},
            ],
        },
        {
            key: 'meta', label: '其他', type: 'object', description: '', required: false,
            children: [
                {key: 'age', label: '年龄', type: 'number', description: '', required: false, children: []},
                {key: 'active', label: '在场', type: 'boolean', description: '', required: false, children: []},
            ],
        },
    ],
}

test('extractJson 支持整段、代码围栏与前后说明文字', () => {
    const plain = extractJson('{"a":1}')
    assert.deepEqual(plain, {ok: true, value: {a: 1}})

    const fenced = extractJson('好的，结果如下：\n```json\n[{"name":"林舟"}]\n```\n希望有帮助')
    assert.deepEqual(fenced, {ok: true, value: [{name: '林舟'}]})

    const bareFence = extractJson('```\n{"ok":true}\n```')
    assert.deepEqual(bareFence, {ok: true, value: {ok: true}})

    const prose = extractJson('结果：{"name":"林舟"} 以上。')
    assert.deepEqual(prose, {ok: true, value: {name: '林舟'}})

    const braceInProse = extractJson('格式说明 {key} 后，结果如下：[{"name":"林舟"}] 完毕')
    assert.deepEqual(braceInProse, {ok: true, value: [{name: '林舟'}]})

    assert.equal(extractJson('').ok, false)
    assert.equal(extractJson('not json').ok, false)
})

test('validateJsonValue 报告必填、类型与未知字段', () => {
    const invalid = validateJsonValue(characterSchema, [{name: '林舟', role: 1, tags: [{x: 1}], extra: true}])
    assert.ok(invalid.errors.some(issue => issue.path === '[0].role' && issue.message.includes('字符串')))
    assert.ok(invalid.errors.some(issue => issue.path === '[0].tags[0]'))
    assert.ok(invalid.warnings.some(issue => issue.path === '[0].extra'))

    const missing = validateJsonValue(characterSchema, [{name: '林舟'}])
    assert.ok(missing.errors.some(issue => issue.path === '[0].role' && issue.message.includes('必填')))

    const wrongRoot = validateJsonValue(characterSchema, {name: '林舟'})
    assert.equal(wrongRoot.errors[0].path, '$')

    const valid = validateJsonValue(characterSchema, [{
        name: '林舟', role: '航海学徒', background: '旧港长大', tags: ['谨慎', '好奇'],
        relations: [{name: '老周', note: '师父'}], meta: {age: 19, active: true},
    }])
    assert.equal(valid.errors.length, 0)
})

test('buildImportPlan 按字段树生成节点，跳过标题字段并使用标签作为 kind', () => {
    const data = [
        {
            name: '林舟', role: '航海学徒', background: '在旧港长大', tags: ['谨慎', '好奇'],
            relations: [{name: '老周', note: '师父'}, {note: '没有名字的关系'}],
            meta: {age: 19, active: true},
        },
        {name: '沈砚', role: '档案官', background: '', tags: [], relations: [], meta: {}},
    ]
    assert.equal(inferTitleFieldKey(characterSchema, null), 'name')
    const plan = buildImportPlan(characterSchema, data, 'name')
    assert.equal(plan.roots.length, 2)
    assert.equal(plan.roots[0].node.title, '林舟')
    assert.equal(plan.roots[0].node.kind, '人物')
    assert.deepEqual(plan.roots[0].node.children.map(child => child.title), ['身份定位', '背景', '标签', '关系', '其他'])
    assert.ok(!plan.roots[0].node.children.some(child => child.title === '姓名'))

    const tags = plan.roots[0].node.children.find(child => child.title === '标签')
    assert.equal(tags?.kind, '标签')
    assert.equal(tags?.content, '- 谨慎\n- 好奇')

    const relations = plan.roots[0].node.children.find(child => child.title === '关系')
    assert.equal(relations?.children[0].title, '老周')
    assert.deepEqual(relations?.children[0].children.map(child => child.title), ['说明'])
    assert.equal(relations?.children[1].title, '关系 2')
    assert.deepEqual(relations?.children[1].children.map(child => child.title), ['说明'])

    const meta = plan.roots[0].node.children.find(child => child.title === '其他')
    assert.deepEqual(meta?.children.map(child => [child.title, child.content]), [['年龄', '19'], ['在场', 'true']])
    assert.equal(plan.roots[1].node.title, '沈砚')
    assert.equal(countPlanNodes([plan.roots[0].node]), 1 + countPlanNodes(plan.roots[0].node.children))
})

test('characterDraftsFromPlan 映射到现有角色字段与 Markdown 档案', () => {
    const plan = buildImportPlan(characterSchema, [{
        name: '林舟', role: '航海学徒', background: '在旧港长大', tags: ['谨慎', '好奇'],
        relations: [{name: '老周', note: '师父'}], meta: {age: 19, active: true},
    }], 'name')
    const [character] = characterDraftsFromPlan(plan.roots)
    assert.equal(character.name, '林舟')
    assert.equal(character.role, '航海学徒')
    assert.ok(character.profile.includes('## 背景\n\n在旧港长大'))
    assert.ok(character.profile.includes('## 语言风格') === false)
    assert.ok(character.profile.includes('## 标签\n\n- 谨慎\n- 好奇'))
    assert.ok(character.profile.includes('## 关系'))
    assert.deepEqual(character.current_state, {})
})

test('worldSectionsFromPlan 生成可追加到 world_bible 的 Markdown 小节', () => {
    const schema: JsonFieldNode = {
        key: 'setting', label: '背景设定', type: 'object', description: '', required: false,
        children: [
            {key: 'title', label: '名称', type: 'string', description: '', required: true, children: []},
            {key: 'overview', label: '概述', type: 'text', description: '', required: false, children: []},
            {key: 'details', label: '细节', type: 'object', description: '', required: false, children: [
                {key: 'rule', label: '规则', type: 'text', description: '', required: false, children: []},
            ]},
        ],
    }
    const plan = buildImportPlan(schema, {title: '后院', overview: '旧宅后院', details: {rule: '夜里不能点灯'}}, 'title')
    const markdown = worldSectionsFromPlan(plan.roots)
    assert.ok(markdown.startsWith('## 后院'))
    assert.ok(markdown.includes('### 概述\n\n旧宅后院'))
    assert.ok(markdown.includes('### 细节\n\n#### 规则\n\n夜里不能点灯'))

    const drafts = worldSettingDraftsFromPlan(plan.roots)
    assert.equal(drafts.length, 1)
    assert.equal(drafts[0].title, '后院')
    assert.ok(drafts[0].content.includes('### 概述\n\n旧宅后院'))
    assert.ok(drafts[0].content.includes('#### 规则\n\n夜里不能点灯'))
})

test('buildImportPlan 支持根对象与标题字段回退', () => {
    const schema: JsonFieldNode = {
        key: 'setting', label: '背景设定', type: 'object', description: '', required: false,
        children: [
            {key: 'title', label: '名称', type: 'string', description: '', required: true, children: []},
            {key: 'overview', label: '概述', type: 'text', description: '', required: false, children: []},
            {key: 'details', label: '细节', type: 'text', description: '', required: false, children: []},
        ],
    }
    const plan = buildImportPlan(schema, {title: '后院', overview: '旧宅后院', details: '一口井'}, 'title')
    assert.equal(plan.roots.length, 1)
    assert.equal(plan.roots[0].node.title, '后院')
    assert.equal(plan.roots[0].node.kind, '背景设定')
    assert.deepEqual(plan.roots[0].node.children.map(child => [child.title, child.kind, child.content]), [
        ['概述', '概述', '旧宅后院'],
        ['细节', '细节', '一口井'],
    ])

    const fallback = buildImportPlan(schema, {title: '   ', overview: '只有概述'}, 'title')
    assert.equal(fallback.roots[0].node.title, '背景设定')
    assert.deepEqual(fallback.roots[0].node.children.map(child => child.title), ['名称', '概述'])
})
