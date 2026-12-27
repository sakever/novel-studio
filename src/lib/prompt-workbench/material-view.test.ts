import test from 'node:test'
import assert from 'node:assert/strict'
import type {Methodology, Memory, Project} from '../types'
import {buildMaterialView, parseMarkdownSections} from './material-view'

const project: Project = {
    id: 'p1', title: '测试', genre: '悬疑', platform: '番茄小说', target_words: 100000,
    premise: '雾港故事',
    world_bible: '',
    story_outline: '',
    style_guide: '',
}

const memory: Memory = {
    characters: [{
        id: 'c1', name: '林舟', role: '航海学徒',
        profile: '旧港长大的少年。\n\n## 背景\n出身贫寒\n\n## 语言风格\n寡言克制',
        status: 'alive', current_state: {所在位置: '旧灯塔', 状态: '清醒'},
    }],
    entities: [{
        id: 'e1', entity_type: 'item', name: '铜钥匙', profile: '刻着海鸟的钥匙', status: 'active', current_state: {持有者: '林舟'},
    }],
    world_settings: [
        {id: 'ws-basic', category: 'basic', parent_id: null, title: '故事简介', content: '雾港故事', sort_order: 0},
        {id: 'ws-rules', category: 'rules', parent_id: null, title: '世界观总览', content: '开场提示', sort_order: 0},
        {id: 'ws-bg', category: 'rules', parent_id: 'ws-rules', title: '背景', content: '世界背景', sort_order: 0},
        {id: 'ws-site', category: 'rules', parent_id: 'ws-bg', title: '场地', content: '场地说明', sort_order: 0},
        {id: 'ws-outline', category: 'outline', parent_id: null, title: '全书大纲', content: '全书大纲内容', sort_order: 0},
        {id: 'ws-style', category: 'style', parent_id: null, title: '文风档案', content: '文风：克制', sort_order: 0},
    ],
    events: [{id: 'ev1', description: '林舟在灯塔找到铜钥匙', story_time: '雾潮前夜', chapter_number: 1}],
    knowledge_changes: [{id: 'k1', character_name: '林舟', fact: '钥匙能打开档案室', source: '守塔人', certainty: 'confirmed', chapter_number: 1}],
    foreshadowings: [{id: 'f1', label: '海鸟徽记', description: '与失踪船长有关', planned_payoff: '揭示船长身份', status: 'open', introduced_chapter: 1}],
    summaries: [{id: 'ch1', number: 1, title: '旧灯塔', summary: '林舟找到钥匙。'}],
    pending_proposals: 2,
}

const methodologies: Methodology[] = [
    {id: 'm1', title: '场景目标法', category: '通用方法', genres: [], summary: '', source_note: '', content: '每个场景都要有目标与阻碍', enabled: true, is_builtin: true},
    {id: 'm2', title: '禁用方法', category: '通用方法', genres: [], summary: '', source_note: '', content: '不应出现', enabled: false, is_builtin: true},
    {id: 'm3', title: '黄金三章', category: '网文技法', genres: [], summary: '', source_note: '', content: '前三章快速建立冲突', enabled: true, is_builtin: true},
]

test('parseMarkdownSections 按标题层级构建树，正文与父级分离', () => {
    const parsed = parseMarkdownSections('开场提示\n\n## 背景\n世界背景\n\n### 场地\n场地说明\n\n#### 后院\n后院细节\n\n#### 前厅\n前厅细节\n\n## 力量体系\n潮汐之力')
    assert.equal(parsed.preamble, '开场提示')
    assert.deepEqual(parsed.sections.map(section => section.title), ['背景', '力量体系'])
    const background = parsed.sections[0]
    assert.equal(background.content, '世界背景')
    assert.equal(background.children[0].title, '场地')
    assert.equal(background.children[0].content, '场地说明')
    assert.deepEqual(background.children[0].children.map(child => [child.title, child.content]), [
        ['后院', '后院细节'],
        ['前厅', '前厅细节'],
    ])
    assert.equal(parsed.sections[1].content, '潮汐之力')
})

test('buildMaterialView 从结构化世界观设定条目派生分类与子节点树', () => {
    const nodes = buildMaterialView({project, memory, methodologies})
    const byId = new Map(nodes.map(node => [node.id, node]))
    assert.equal(byId.get('world:root')?.title, '世界观设定')
    assert.equal(byId.get('world:category:basic')?.kind, '设定')
    assert.equal(byId.get('world:setting:ws-basic')?.parent_id, 'world:category:basic')
    assert.equal(byId.get('world:setting:ws-basic')?.content, '雾港故事')
    assert.equal(byId.get('world:category:rules')?.title, '世界运行规则')
    assert.equal(byId.get('world:category:rules')?.kind, '背景')
    assert.equal(byId.get('world:setting:ws-rules')?.parent_id, 'world:category:rules')
    assert.equal(byId.get('world:setting:ws-rules')?.content, '开场提示')
    assert.equal(byId.get('world:setting:ws-bg')?.parent_id, 'world:setting:ws-rules')
    assert.equal(byId.get('world:setting:ws-site')?.parent_id, 'world:setting:ws-bg')
    assert.equal(byId.get('world:setting:ws-site')?.content, '场地说明')
    assert.equal(byId.get('world:category:outline')?.kind, '大纲')
    assert.equal(byId.get('world:setting:ws-outline')?.title, '全书大纲')
    assert.equal(byId.get('world:category:style')?.kind, '文风')
    assert.equal(byId.get('world:setting:ws-style')?.source?.view, 'world')
})

test('buildMaterialView 从人物、实体、记忆中心与写作方法库派生节点', () => {
    const nodes = buildMaterialView({project, memory, methodologies})
    const byId = new Map(nodes.map(node => [node.id, node]))
    assert.equal(byId.get('character:c1')?.title, '林舟')
    assert.ok(byId.get('character:c1')?.content.includes('身份：航海学徒'))
    assert.ok(byId.get('character:c1')?.content.includes('旧港长大的少年。'))
    assert.equal(byId.get('character:c1:0')?.title, '背景')
    assert.equal(byId.get('character:c1:0')?.kind, '人物资料')
    assert.equal(byId.get('character:c1:0')?.content, '出身贫寒')
    assert.equal(byId.get('character:c1:1')?.title, '语言风格')
    assert.equal(byId.get('character:c1:state')?.title, '当前状态')
    const stateTitles = nodes.filter(node => node.parent_id === 'character:c1:state').map(node => node.title)
    assert.deepEqual(stateTitles, ['所在位置', '状态'])

    assert.equal(byId.get('entity:e1')?.title, '铜钥匙')
    assert.equal(byId.get('entity:e1')?.kind, '物品')
    assert.equal(byId.get('entity:e1')?.parent_id, 'people:entities:item')
    assert.equal(byId.get('entity:e1:state')?.title, '当前状态')

    assert.equal(byId.get('summary:ch1')?.title, '第 1 章 · 旧灯塔')
    assert.equal(byId.get('event:ev1')?.kind, '事件')
    assert.ok(byId.get('event:ev1')?.content.includes('故事时间：雾潮前夜'))
    assert.equal(byId.get('knowledge:k1')?.kind, '知识')
    assert.ok(byId.get('knowledge:k1')?.title.includes('林舟'))
    assert.equal(byId.get('foreshadowing:f1')?.title, '海鸟徽记')
    assert.ok(byId.get('foreshadowing:f1')?.content.includes('未回收'))
    assert.equal(byId.get('memory:root')?.source?.view, 'memory')

    assert.equal(byId.get('method:m1')?.title, '场景目标法')
    assert.equal(byId.get('method:m1')?.parent_id, `methods:category:${encodeURIComponent('通用方法')}`)
    assert.equal(byId.get('method:m2'), undefined)
    assert.equal(byId.get('method:m3')?.parent_id, `methods:category:${encodeURIComponent('网文技法')}`)
    assert.equal(byId.get('methods:root')?.source?.view, 'methodology')
})

test('buildMaterialView 跳过空分类，不产生空树节点', () => {
    const emptyProject: Project = {...project, premise: '', world_bible: '', story_outline: '', style_guide: ''}
    const emptyMemory: Memory = {
        ...memory, characters: [], entities: [], world_settings: [], events: [],
        knowledge_changes: [], foreshadowings: [], summaries: [],
    }
    const nodes = buildMaterialView({project: emptyProject, memory: emptyMemory, methodologies: []})
    assert.deepEqual(nodes, [])
})
