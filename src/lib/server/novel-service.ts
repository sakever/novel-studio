import {createHash, randomUUID} from 'node:crypto'
import {existsSync, readFileSync, mkdirSync, writeFileSync, readdirSync, unlinkSync, rmSync} from 'node:fs'
import path from 'node:path'
import {DATA_DIR, PROJECTS_DIR, all, one, run, transaction, type SqlRow} from './db'
import {ApiFault} from './api-fault'
import {dispatchWorkbenchApi} from './workbench-service'
import {analyzeQuery, searchProject} from './search'
import type {GeneratedCharacter, SearchResult, WorldSetting, WorldSettingCategory} from '../types'
import {
    isWorldSettingCategory, markdownToWorldSettingForest, WORLD_SETTING_CATEGORIES, worldSettingsToMarkdown,
    type WorldSettingSeedNode,
} from '../world-settings'

const ROOT = process.cwd()
const now = () => new Date().toISOString()
const makeId = (prefix: string) => `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`
const json = (value: unknown) => JSON.stringify(value ?? null)
const fromJson = <T, >(value: string | null | undefined, fallback: T): T => {
    try {
        return value ? JSON.parse(value) as T : fallback
    } catch {
        return fallback
    }
}
const wordCount = (text: string) => (text || '').replace(/\s+/g, '').length
const isDemoBody = '雾潮封港的前夜，林舟在旧灯塔找到了铜钥匙。守塔人告诉他，钥匙能打开档案室。铜面上刻着一只闭眼的海鸟，和失踪船长留下的徽记一模一样。'

export {ApiFault} from './api-fault'

function fail(message: string, status = 400): never {
    throw new ApiFault(message, status)
}

const requireString = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback
const projectById = (projectId: string): SqlRow => {
    const row = one('SELECT * FROM projects WHERE id=?', projectId)
    if (!row) fail('小说项目不存在', 404)
    return {...row, is_demo: Boolean(row.is_demo)}
}
const chapterById = (projectId: string, chapterId: string): SqlRow => {
    const row = one('SELECT * FROM chapters WHERE id=? AND project_id=?', chapterId, projectId)
    if (!row) fail('章节不存在', 404)
    return row
}
const updateFts = (chapter: SqlRow) => {
    run('DELETE FROM chapter_fts WHERE chapter_id=?', chapter.id)
    run('INSERT INTO chapter_fts(chapter_id,project_id,title,outline,body,summary) VALUES(?,?,?,?,?,?)',
        chapter.id, chapter.project_id, chapter.title, chapter.outline, chapter.body, chapter.summary)
}

function safeProjectDir(projectId: string) {
    const directory = path.resolve(PROJECTS_DIR, projectId)
    if (!directory.startsWith(path.resolve(PROJECTS_DIR) + path.sep)) fail('无效项目路径', 400)
    return directory
}

function saveProjectFiles(project: SqlRow) {
    const root = safeProjectDir(project.id)
    mkdirSync(path.join(root, 'chapters'), {recursive: true})
    mkdirSync(path.join(root, 'memory', 'summaries'), {recursive: true})
    mkdirSync(path.join(root, 'memory', 'proposals'), {recursive: true})
    writeFileSync(path.join(root, 'project.json'), JSON.stringify(project, null, 2), 'utf8')
    const settings = listWorldSettings(String(project.id))
    writeFileSync(path.join(root, 'world.md'), worldSettingsToMarkdown(settings, 'rules'), 'utf8')
    writeFileSync(path.join(root, 'style.md'), worldSettingsToMarkdown(settings, 'style'), 'utf8')
    writeFileSync(path.join(root, 'outline.md'), worldSettingsToMarkdown(settings, 'outline'), 'utf8')
}

function listWorldSettings(projectId: string): WorldSetting[] {
    return all('SELECT id, project_id, category, parent_id, title, content, sort_order, created_at, updated_at FROM world_settings WHERE project_id=? ORDER BY category, sort_order, created_at, id', projectId)
        .map(row => ({
            id: String(row.id),
            project_id: String(row.project_id),
            category: row.category as WorldSettingCategory,
            parent_id: row.parent_id ? String(row.parent_id) : null,
            title: String(row.title || ''),
            content: String(row.content || ''),
            sort_order: Number(row.sort_order || 0),
            created_at: String(row.created_at || ''),
            updated_at: String(row.updated_at || ''),
        }))
}

function insertWorldSettingTree(projectId: string, category: WorldSettingCategory, node: WorldSettingSeedNode, parentId: string | null, sortOrder: number, timestamp: string) {
    const id = makeId('ws')
    run('INSERT INTO world_settings(id,project_id,category,parent_id,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id, projectId, category, parentId, node.title, node.content, sortOrder, timestamp, timestamp)
    node.children.forEach((child, index) => insertWorldSettingTree(projectId, category, child, id, index, timestamp))
    return id
}

function seedWorldSettings(projectId: string, fields: Partial<Record<WorldSettingCategory, string>>) {
    const timestamp = now()
    for (const meta of WORLD_SETTING_CATEGORIES) {
        const text = fields[meta.key]
        if (!text || !text.trim()) continue
        markdownToWorldSettingForest(meta.key, text).forEach((node, index) => {
            insertWorldSettingTree(projectId, meta.key, node, null, index, timestamp)
        })
    }
}

function replaceWorldSettingCategory(projectId: string, category: WorldSettingCategory, markdown: string) {
    run('DELETE FROM world_settings WHERE project_id=? AND category=?', projectId, category)
    const timestamp = now()
    markdownToWorldSettingForest(category, markdown).forEach((node, index) => {
        insertWorldSettingTree(projectId, category, node, null, index, timestamp)
    })
}

function slugify(value: string) {
    return value.trim().replace(/[^\w\-\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36).toLowerCase() || 'chapter'
}

function saveChapterFile(projectId: string, chapter: SqlRow) {
    const root = path.join(safeProjectDir(projectId), 'chapters')
    mkdirSync(root, {recursive: true})
    const prefix = String(chapter.number).padStart(4, '0')
    const target = path.join(root, `${prefix}-${slugify(chapter.title || 'chapter')}.md`)
    const content = `# 第 ${chapter.number} 章 ${chapter.title || ''}\n\n<!-- status: ${chapter.status || 'planning'} -->\n\n## 章节纲要\n\n${chapter.outline || ''}\n\n## 正文\n\n${chapter.body || ''}\n`
    writeFileSync(target, content, 'utf8')
    for (const file of readdirSync(root)) {
        if (file.startsWith(`${prefix}-`) && file.endsWith('.md') && path.join(root, file) !== target) {
            try {
                unlinkSync(path.join(root, file))
            } catch { /* best-effort stale export cleanup */
            }
        }
    }
    return target
}

// ---------- Methodology knowledge base (global, stored in DB) ----------
function readMethodologyIndex(): SqlRow[] {
    const indexPath = path.join(ROOT, 'knowledge', 'index.json')
    if (!existsSync(indexPath)) return []
    try {
        const entries = JSON.parse(readFileSync(indexPath, 'utf8')) as SqlRow[]
        return entries.map(entry => {
            const candidate = path.resolve(ROOT, 'knowledge', String(entry.file || ''))
            const base = path.resolve(ROOT, 'knowledge') + path.sep
            const content = candidate.startsWith(base) && existsSync(candidate) ? readFileSync(candidate, 'utf8') : ''
            return {...entry, genres: entry.genres || [], content}
        })
    } catch {
        return []
    }
}

function seedMethodologies() {
    if (one('SELECT COUNT(*) AS n FROM methodologies')?.n > 0) return
    const timestamp = now()
    readMethodologyIndex().forEach((entry, index) => {
        run(`INSERT INTO methodologies(id,title,category,genres_json,summary,source_note,content,enabled,is_builtin,sort_order,created_at,updated_at)
             VALUES(?,?,?,?,?,?,?,1,1,?,?,?)`,
            entry.id, entry.title, entry.category || '通用方法', json(entry.genres || []), entry.summary || '',
            entry.source_note || '', entry.content || '', index, timestamp, timestamp)
    })
}

function listMethodologies(): SqlRow[] {
    seedMethodologies()
    return all('SELECT * FROM methodologies ORDER BY sort_order, created_at').map(row => ({
        ...row, genres: fromJson(row.genres_json, []), enabled: Boolean(row.enabled), is_builtin: Boolean(row.is_builtin),
    }))
}

function methodologyContext(limit = 6500) {
    seedMethodologies()
    const chunks = all(`SELECT title, content FROM methodologies WHERE enabled=1 AND content<>'' ORDER BY sort_order, created_at`)
        .map(item => `### ${item.title}\n${String(item.content).trim()}`)
    if (!chunks.length || limit <= 0) return ''
    const budget = limit - 2 * (chunks.length - 1)
    if (budget < chunks.length) return chunks.join('\n\n').slice(0, limit)
    const sizes = chunks.map(chunk => Math.min(Math.floor(budget / chunks.length), chunk.length))
    let surplus = budget - sizes.reduce((sum, size) => sum + size, 0)
    for (let i = 0; i < chunks.length; i++) {
        const extra = Math.min(surplus, chunks[i].length - sizes[i])
        sizes[i] += extra
        surplus -= extra
    }
    return chunks.map((chunk, index) => chunk.slice(0, sizes[index])).join('\n\n')
}

// ---------- LLM adapter: all secrets remain server-side ----------
const LLM_BASE_URL = (process.env.LLM_BASE_URL || '').trim().replace(/\/$/, '')
const LLM_API_KEY = (process.env.LLM_API_KEY || '').trim()
const LLM_MODEL = (process.env.LLM_MODEL || '').trim()
const LLM_TEMPERATURE = Number(process.env.LLM_TEMPERATURE || 0.85)
const LLM_MAX_OUTPUT_TOKENS = Number(process.env.LLM_MAX_OUTPUT_TOKENS || 24000)
const LLM_TIMEOUT_SECONDS = Number(process.env.LLM_TIMEOUT_SECONDS || 180)
const LLM_MAX_RETRIES = Math.max(0, Number(process.env.LLM_MAX_RETRIES || 1))
const LLM_ENABLED = Boolean(LLM_API_KEY && LLM_BASE_URL && LLM_MODEL)
const llmEndpoint = () => LLM_BASE_URL.endsWith('/chat/completions') ? LLM_BASE_URL : `${LLM_BASE_URL}/chat/completions`

async function llmRequest(system: string, prompt: string, options: {
    temperature?: number;
    maxTokens?: number;
    stream?: boolean;
    signal?: AbortSignal
} = {}) {
    if (!LLM_ENABLED) {
        const missing = [!LLM_BASE_URL && 'LLM_BASE_URL', !LLM_API_KEY && 'LLM_API_KEY', !LLM_MODEL && 'LLM_MODEL'].filter(Boolean)
        fail(`模型接口尚未配置完整，缺少：${missing.join('、')}`, 502)
    }
    console.log('\n========== [LLM 请求] ==========')
    console.log('模型:', LLM_MODEL, '| 温度:', options.temperature ?? LLM_TEMPERATURE, '| max_tokens:', options.maxTokens ?? LLM_MAX_OUTPUT_TOKENS, '| stream:', Boolean(options.stream))
    console.log('---------- system ----------')
    console.log(system)
    console.log('---------- user ----------')
    console.log(prompt)
    console.log('========== [LLM 请求结束] ==========\n')
    let lastError = '未知错误'
    for (let attempt = 0; attempt <= LLM_MAX_RETRIES; attempt++) {
        try {
            const response = await fetch(llmEndpoint(), {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${LLM_API_KEY}`,
                    'Content-Type': 'application/json',
                    Accept: options.stream ? 'text/event-stream' : 'application/json'
                },
                body: JSON.stringify({
                    model: LLM_MODEL,
                    messages: [{role: 'system', content: system}, {role: 'user', content: prompt}],
                    temperature: options.temperature ?? LLM_TEMPERATURE,
                    max_tokens: options.maxTokens ?? LLM_MAX_OUTPUT_TOKENS,
                    ...(options.stream ? {stream: true} : {}),
                }),
                signal: options.signal ? AbortSignal.any([AbortSignal.timeout(Math.max(5, LLM_TIMEOUT_SECONDS) * 1000), options.signal]) : AbortSignal.timeout(Math.max(5, LLM_TIMEOUT_SECONDS) * 1000),
                cache: 'no-store',
            })
            if (response.ok) return response
            let detail = ''
            try {
                const payload = await response.json() as any
                const err = payload?.error ?? payload
                detail = typeof err === 'object' ? String(err.message || err.detail || JSON.stringify(err)) : String(err)
            } catch {
                detail = (await response.text()).slice(0, 1200)
            }
            detail = detail.replaceAll(LLM_API_KEY, '[REDACTED_API_KEY]').slice(0, 1200)
            lastError = `HTTP ${response.status}: ${detail}`
            if (![408, 409, 425, 429, 500, 502, 503, 504].includes(response.status)) break
        } catch (error) {
            lastError = error instanceof Error && error.name === 'TimeoutError'
                ? `请求超时（${LLM_TIMEOUT_SECONDS}s）`
                : `网络请求失败：${error instanceof Error ? error.message : String(error)}`
            // 用户停止生成时不要触发重试。
            if (options.signal?.aborted) break
        }
        if (attempt < LLM_MAX_RETRIES) await new Promise(resolve => setTimeout(resolve, Math.min(1500 * (attempt + 1), 4000)))
    }
    fail(`模型请求失败。请检查中转站地址、模型名称、Key 权限和配额。详情：${lastError}`, 502)
}

async function llmGenerate(system: string, prompt: string, options: { temperature?: number; maxTokens?: number } = {}) {
    const response = await llmRequest(system, prompt, options)
    const payload = await response.json() as any
    const content = payload?.choices?.[0]?.message?.content
    const text = typeof content === 'string'
        ? content.trim()
        : Array.isArray(content) ? content.filter((item: any) => ['text', 'output_text'].includes(item?.type)).map((item: any) => String(item.text || '')).join('\n').trim() : ''
    if (!text) {
        const choice = payload?.choices?.[0]
        const finishReason = choice?.finish_reason
        // 推理模型在 max_tokens 不足时会在推理阶段被截断，content 为空但 reasoning_content 有内容。
        if (finishReason === 'length' && choice?.message?.reasoning_content) {
            fail('模型在推理阶段就用完了输出上限（max_tokens 过小），尚未生成正文。请调大输出 token 上限后重试。', 502)
        }
        fail(`模型未返回文本内容。${choice?.message?.refusal || '请检查模型响应或安全策略。'}`, 502)
    }
    return text
}

function parseModelJson<T>(raw: string, label: string): T {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start < 0 || end <= start) fail(`模型返回的${label} JSON 无法解析，请重试。`, 502)
    try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T
    } catch (error) {
        fail(`模型返回的${label} JSON 格式不正确：${error instanceof Error ? error.message : String(error)}`, 502)
    }
}

// ---------- Dynamic approved context ----------
function stateBefore(row: SqlRow, kind: 'character' | 'entity', chapterNumber: number): [string, Record<string, string>] {
    const historyTable = kind === 'character' ? 'character_state_history' : 'entity_state_history'
    const foreignKey = kind === 'character' ? 'character_id' : 'entity_id'
    if (row.updated_chapter == null || row.updated_chapter < chapterNumber) {
        return [row.status, fromJson(row.current_state_json, {})]
    }
    const history = all(`SELECT field, after_value
                         FROM ${historyTable}
                         WHERE ${foreignKey} = ?
                           AND chapter_number < ?
                         ORDER BY chapter_number, rowid`, row.id, chapterNumber)
    const state: Record<string, string> = {}
    for (const change of history) if (change.after_value) state[change.field] = change.after_value
    if (kind === 'character') {
        const statusHistory = all(`SELECT after_value
                                   FROM character_state_history
                                   WHERE character_id = ?
                                     AND chapter_number < ?
                                     AND field IN ('life_status', 'status')
                                   ORDER BY chapter_number DESC, rowid DESC`, row.id, chapterNumber)
        for (const change of statusHistory) {
            const value = String(change.after_value).toLowerCase()
            if (['alive', '存活', '活着'].includes(value)) return ['alive', state]
            if (['dead', 'deceased'].includes(value) || value.includes('死亡')) return ['dead', state]
        }
    }
    return ['未确认', state]
}

function formatSearchHits(hits: SearchResult[]) {
    return hits.map(row => {
        const chapterLabel = row.chapter_number != null ? `第 ${row.chapter_number} 章` : '未注明章节'
        if (row.kind === 'chapter') return `- [章节] 第 ${row.chapter_number ?? '?'} 章《${row.title}》：${row.snippet}`
        if (row.kind === 'event') return `- [事件] ${chapterLabel} · ${row.title}：${row.snippet}`
        if (row.kind === 'knowledge') return `- [人物认知] ${chapterLabel} · ${row.title}：${row.snippet}`
        if (row.kind === 'foreshadowing') return `- [伏笔] ${row.title}（第 ${row.chapter_number ?? '?'} 章引入）：${row.snippet}`
        if (row.kind === 'character') return `- [人物] ${row.title}：${row.snippet}`
        if (row.kind === 'entity') return `- [实体] ${row.title}：${row.snippet}`
        return `- [${row.kind}] ${row.title}：${row.snippet}`
    }).join('\n')
}

function chapterIntentQuery(chapter: SqlRow) {
    let outline = String(chapter.outline || '')
    try {
        const parsed = JSON.parse(outline)
        if (parsed && typeof parsed === 'object') {
            const beats = Array.isArray(parsed.beats) ? parsed.beats : []
            outline = [parsed.goal, ...beats, parsed.ending]
                .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
                .join(' ')
        }
    } catch { /* plain-text outline */
    }
    return `${chapter.title || ''} ${outline}`.trim()
}

function buildContext(projectId: string, currentChapterId: string | null, query = '', opts: {methodology?: boolean; outline?: boolean} = {}) {
    const project = projectById(projectId)
    const current = currentChapterId ? one('SELECT * FROM chapters WHERE id=? AND project_id=?', currentChapterId, projectId) : undefined
    const before = current?.number ?? 1e9
    const summaries = all('SELECT number,title,summary FROM chapters WHERE project_id=? AND number<? AND summary<>\'\' ORDER BY number DESC LIMIT 10', projectId, before).reverse()
    const recent = all('SELECT number,title,body FROM chapters WHERE project_id=? AND number<? AND body<>\'\' ORDER BY number DESC LIMIT 1', projectId, before).reverse()
    const characters = all(`SELECT id, name, role, profile, current_state_json, status, updated_chapter
                            FROM characters
                            WHERE project_id = ?
                              AND (updated_chapter IS NULL OR updated_chapter < ? OR EXISTS (SELECT 1
                                                                                             FROM character_state_history h
                                                                                             WHERE h.character_id = characters.id
                                                                                               AND h.chapter_number < ?))
                            ORDER BY updated_at DESC LIMIT 30`, projectId, before, before)
    const entities = all(`SELECT id, entity_type, name, profile, current_state_json, status, updated_chapter
                          FROM entities
                          WHERE project_id = ?
                            AND (updated_chapter IS NULL OR updated_chapter < ? OR EXISTS (SELECT 1
                                                                                           FROM entity_state_history h
                                                                                           WHERE h.entity_id = entities.id
                                                                                             AND h.chapter_number < ?))
                          ORDER BY updated_at DESC LIMIT 30`, projectId, before, before)
    const foreshadows = all(`SELECT id, label, description, introduced_chapter, planned_payoff, status
                             FROM foreshadowings
                             WHERE project_id = ?
                               AND introduced_chapter < ?
                               AND COALESCE(updated_chapter, introduced_chapter) < ?
                               AND status NOT IN ('paid_off', 'abandoned')
                             ORDER BY introduced_chapter LIMIT 40`, projectId, before, before)
    const events = all(`SELECT id, chapter_number, event_type, subject_id, description, story_time
                        FROM events
                        WHERE project_id = ?
                          AND canon_status = 'confirmed'
                          AND chapter_number < ?
                        ORDER BY chapter_number DESC LIMIT 35`, projectId, before)
    const knowledge = all(`SELECT id, chapter_number, character_name, fact, source, certainty
                           FROM knowledge_changes
                           WHERE project_id = ?
                             AND canon_status = 'confirmed'
                             AND chapter_number < ?
                           ORDER BY chapter_number DESC LIMIT 60`, projectId, before)
    const exclude = {
        chapterNumbers: new Set<number>([...summaries.map(row => Number(row.number)), ...recent.map(row => Number(row.number))]),
        eventIds: new Set<string>(events.map(row => String(row.id))),
        knowledgeIds: new Set<string>(knowledge.map(row => String(row.id))),
        foreshadowingIds: new Set<string>(foreshadows.map(row => String(row.id))),
    }
    const retrieved = query.trim()
        ? searchProject(projectId, query, {mode: 'context', beforeNumber: before, limit: 6, exclude})
        : []
    const section = (title: string, content: string) => `\n## ${title}\n${content.trim() || '（暂未填写）'}\n`
    const worldRows = listWorldSettings(projectId)
    const settingMarkdown = (category: WorldSettingCategory) => worldSettingsToMarkdown(worldRows, category)
    const out = [
        `# 小说项目：${project.title}`,
        `题材：${project.genre} | 平台：${project.platform} | 目标字数：${project.target_words}`,
        section('故事简介', settingMarkdown('basic')),
        section('已批准世界观', settingMarkdown('rules').slice(0, 14000)),
        section('文风要求', settingMarkdown('style').slice(0, 6000)),
        ...(opts.methodology ? [section('创作方法论参考', methodologyContext())] : []),
        section('当前全书/卷纲', settingMarkdown('outline').slice(0, 7000)),
        section('人物档案（当前章前状态）', characters.map(row => {
            const [status, state] = stateBefore(row, 'character', before)
            return `- ${row.name}（${row.role}，状态=${status}）：${row.profile}；状态数据=${JSON.stringify(state)}`
        }).join('\n')),
        section('重要实体（物品/地点/势力等）', entities.map(row => {
            const [status, state] = stateBefore(row, 'entity', before)
            return `- [${row.entity_type}] ${row.name}（${status}）：${row.profile}；状态=${JSON.stringify(state)}`
        }).join('\n')),
        section('最近十章摘要（按时间顺序）', summaries.map(row => `- 第 ${row.number} 章《${row.title}》：${row.summary}`).join('\n')),
        section('最近一章正文片段（衔接语感）', recent.map(row => `### 第 ${row.number} 章《${row.title}》\n${String(row.body || '').slice(-3500)}`).join('\n\n')),
        section('尚未回收的伏笔', foreshadows.map(row => `- ${row.label}（第 ${row.introduced_chapter} 章引入，状态=${row.status}）：${row.description}；计划：${row.planned_payoff}`).join('\n')),
        section('近期已确认事件', events.reverse().map(row => `- 第 ${row.chapter_number} 章 [${row.event_type}] ${row.subject_id}：${row.description}（故事时间：${row.story_time || '未注明'}）`).join('\n')),
        section('人物知识边界（谁知道什么）', knowledge.reverse().map(row => `- ${row.character_name} 在第 ${row.chapter_number} 章得知：${row.fact}；来源：${row.source || '未注明'}；确定性：${row.certainty}`).join('\n')),
    ]
    if (retrieved.length) out.push(section('关键词检索到的历史证据（自动关键词匹配，仅供参考，请核对章节与来源）', formatSearchHits(retrieved)))
    if (current && opts.outline !== false) out.push(section('当前章节已有章纲', current.outline))
    return out.join('\n')
}

// ---------- Prompt contracts (kept in sync with the original FastAPI implementation) ----------
const SYSTEM_AUTHOR = `你是一位专业的中文长篇网络小说作者，与人类作者协作。你的职责是把作者的剧情意图写成有画面感、有人物行动、有情绪推进的小说正文。\n必须遵守：\n1. 以用户章纲和已批准设定为最高事实依据；不得擅自改写人物生死、能力边界、物品归属、时间线和人物已知信息。\n2. 不要把章纲扩写成流水账。场景必须有目标、阻碍、行动、反馈；对话要体现人物差异和关系张力。\n3. 情绪应通过行为、细节、选择和对话呈现，避免连续解释情绪或堆砌形容词。\n4. 不为凑字数重复信息，不使用机械的“首先/其次/最后”叙述，不用旁白替读者解释显而易见的内容。\n5. 结尾应推动下一章，可以是新问题、局势变化、选择、危机或信息揭示；不要为了钩子强行制造无逻辑反转。\n6. 如果上下文与章纲冲突，优先标注冲突并按已批准设定写作，不要自行发明补丁。\n7. 只输出小说正文，不要输出写作过程、标题说明或自我评价。`
const SYSTEM_PLANNER = '你是中文长篇网文的剧情主编。围绕全书主线、人物动机和已有伏笔设计简短、可执行的章纲。每个节拍要有明确的因果。不要擅自推翻已批准事实。只输出符合要求的 JSON 对象。'
const SYSTEM_EDITOR = '你是严格但尊重作者意图的中文网文责任编辑。请检查正文：剧情逻辑、人物动机、视角稳定、时间和空间衔接、设定冲突、情绪曲线、节奏、重复表达、对白区分度、章节钩子。区分确定错误、潜在风险和纯审美建议。不要把个人偏好说成客观错误。输出问题清单、优先级、定位依据和可执行修改建议；不要直接改写整章。'
const SYSTEM_MEMORY = '你是小说记忆管理员。你只负责从已完成章节中提取可追溯事实，不负责创造新剧情。摘要要压缩但保留因果、人物选择、重要信息和伏笔。事件必须是正文明确发生的事情；推测、计划、梦境、假设不能当作现实事实。状态变化只记录有明确依据的 before/after；无法确定时写入 notes，不要猜。角色死亡等重大事实必须给出正文证据描述。输出符合提供的 JSON Schema。'
const SYSTEM_CHARACTER = '你是中文长篇小说的人物设计师。请根据故事基础、世界观、大纲、现有剧情和作者要求，设计一位或多位能推动故事的人物。必须遵守：人物数量服从作者输入（明确指定人数时照做，未指定时按描述判断，群体或关系网可以生成多位）；新人物不得与已有人物重名，也不得彼此重名或职能高度重复；档案必须与世界观力量体系、社会结构、时间线一致，不得改写已批准设定；current_state 使用中文键名与字符串值；只输出符合要求的 JSON 对象。'
const SYSTEM_ARCHITECT = '你是中文长篇小说策划编辑，负责把作者的想法扩展成可执行的创作设定。必须遵守：\n1. 严格围绕作者的想法与补充要求，不擅自改变作者明确指定的人物、题材、平台或禁忌；作者没指定的内容可以合理补全。\n2. 四项设定彼此一致：世界规则支撑故事冲突，大纲只使用规则允许的能力，文风适合该题材与发布平台。\n3. 只设计设定和大纲，不写正文；不模仿在世作者；不要把套路化桥段当作卖点罗列。\n4. 不确定的内容写成可调整的方向，不要把猜测包装成既定事实。\n5. 只输出符合契约的 JSON 对象，所有字段值都是字符串。'
const SYSTEM_FILL = '你是中文长篇网文作者，负责在作者已写好的正文中补写作者用花括号标注出的片段。你必须：\n1. 严格按花括号内写明的写作要求补写，不要擅自改动作者已写好的前后文。\n2. 补写内容要与上下文的人物、动机、空间位置、情绪自然衔接，延续既有文风与视角。\n3. 只输出补写出的正文片段本身，不要输出花括号，不要重复作者已写好的前后文，不要加任何说明、标题或自我评价。\n4. 篇幅以能自然完成该片段、推动当下场景为准，不注水。'
const outlinePrompt = (context: string, chapter: SqlRow, instruction: string) => `请为第 ${chapter.number} 章设计短章纲。\n章节暂定标题：${chapter.title}\n作者补充意图：${instruction || '无'}\n\n【动态上下文】\n${context}\n\n只输出一个 JSON 对象：\n{"goal":"一句话说清本章目标","beats":["关键行动与结果","阻力与选择","转折或信息增量"],"ending":"一句话写明本章收束或留给下一章的钩子"}\n写 3–5 个有因果关系的情节节拍。每个字段或节拍尽量少于 60 字，不能超过 120 字，不要写成正文。`
const draftPrompt = (context: string, chapter: SqlRow, instruction: string, targetWords: number) => `请创作第 ${chapter.number} 章正文。\n章节标题：${chapter.title}\n目标篇幅：约 ${targetWords} 个中文字符（允许为质量服务而合理浮动，不要注水）。\n额外要求：${instruction || '无'}\n\n【本章章纲】\n${chapter.outline}\n\n【已批准的小说上下文】\n${context}\n\n写作时先在内部检查人物动机、空间位置、人物所知和物品归属，然后直接输出正文。禁止擅自把待定设定写成既定事实。`
const reviewPrompt = (context: string, chapter: SqlRow) => `请审查第 ${chapter.number} 章《${chapter.title}》。\n\n【已批准上下文】\n${context}\n\n【章纲】\n${chapter.outline}\n\n【正文】\n${chapter.body}\n\n请按“阻断级错误 / 高优先级问题 / 中优先级建议 / 文学表达建议”分层输出。每项尽量引用短句或描述具体段落位置，并说明为什么是问题、建议如何处理。尤其检查死人复活、物品凭空出现、人物越权知情、移动/时间不可能、力量体系矛盾。对于需要语义判断的情况标注“需作者确认”。`
const memoryPrompt = (context: string, chapter: SqlRow) => `从下面正文中提取正式记忆提案。章节：第 ${chapter.number} 章《${chapter.title}》。\n\n【历史上下文，仅用于判断前后变化】\n${context}\n\n【本章正文】\n${chapter.body}\n\n规则：summary 用 150–300 字概括本章因果和关键信息；events 只抽取正文明确发生的事件，subject_name 尽量使用已有正式名称；character_changes 和 entity_changes 只记录正文中明确发生的变化：change_type 必须是具体的状态字段名（如 所在位置、持有者、身体状况、境界、状态），不要使用 introduced、登场 等事件名，也不要把档案描述写进 after；人物或实体在本章首次登场、或上下文显示档案尚待补充时，用 profile 写 1–2 句稳定的档案描述（身份、外观、用途等），其余情况 profile 留空；knowledge_changes 必须写清楚“哪个人物知道了什么、从哪里得知”，不要把读者知道的信息误写成所有角色都知道；foreshadowings 记录确实新埋设、强化或回收的伏笔。对不确定内容写入 uncertainties。绝不能把章纲中计划但正文没有发生的事写入提案。\n\n输出必须是一个 JSON 对象，所有键名与字段名必须与下面契约完全一致：\n{"summary":"150–300 字本章摘要","story_time":"本章故事内时间","locations":["地点名"],"events":[{"event_type":"story_event","subject_name":"涉及的人物或实体名","description":"正文明确发生的事件","story_time":"","evidence":"正文依据"}],"character_changes":[{"name":"人物名","change_type":"状态字段名，如 所在位置/身体状况/状态","before":"变化前的值","after":"变化后的值","profile":"仅当人物首次登场或档案待补充时填写的档案描述，否则留空","evidence":"正文依据"}],"entity_changes":[{"entity_type":"item/location/faction/skill","name":"实体名","change_type":"状态字段名，如 持有者/位置/状态","before":"","after":"","profile":"仅当实体首次登场或档案待补充时填写的档案描述（用途、外观等），否则留空","evidence":""}],"foreshadowings":[{"label":"伏笔短标签","description":"伏笔内容与回收预期","change":"introduced/strengthened/paid_off","evidence":""}],"knowledge_changes":[{"character_name":"得知信息的人物","fact":"得知的具体事实","source":"信息来源","certainty":"confirmed"}],"emotional_beats":["情绪节拍描述"],"uncertainties":["不确定事项"]}\n数组可以为空，但以上键必须齐全，所有取值均为字符串，不要输出 null。只输出 JSON。`

const fillPrompt = (context: string, body: string, instruction: string) => `下面是作者已经写好的章节正文，其中用一对花括号 { } 括起来的是需要你补写的片段，花括号内是该片段的写作要求。\n\n【片段写作要求】\n${instruction}\n\n【已批准的小说上下文】\n${context || '（暂无，请仅依据正文前后文补写）'}\n\n【作者已写好的正文（含 {} 占位）】\n${body}\n\n请补写花括号标注的那一段，并只输出补写出来的正文文字。`

type SettingsContext = {
    title: string; genre: string; platform: string; premise: string;
    world_bible: string; story_outline: string; style_guide: string
}

const settingsPrompt = (current: SettingsContext, targetWords: number, idea: string, instruction: string) => `请根据作者输入，生成这部小说的四项基础设定：故事基础、世界运行规则、全书大纲、文风档案。

【作者的故事想法】
${idea}

【补充要求】
${instruction || '无'}

【当前项目信息（仅供参考；与作者想法冲突时以作者想法为准）】
书名：${current.title || '未定'}
题材：${current.genre || '未定'}
发布平台：${current.platform || '未定'}
目标字数：${targetWords || '未设定'}
当前故事简介：${current.premise || '（未填写）'}
当前世界观：${current.world_bible || '（未填写）'}
当前大纲：${current.story_outline || '（未填写）'}
当前文风：${current.style_guide || '（未填写）'}

只输出一个 JSON 对象，字段契约如下：
{"title":"书名建议（不超过 30 字）","genre":"题材（如 玄幻修仙、都市异能、悬疑推理）","platform":"发布平台（作者未指定时沿用当前平台）","premise":"故事基础：150–300 字，写清主角是谁、核心处境、核心矛盾、主要卖点和长线悬念","world_bible":"世界运行规则（Markdown，600–1200 字），用 ## 分节覆盖：世界结构、力量/规则体系（写明代价与限制）、经济与资源、地理与势力、历史与关键禁忌","story_outline":"全书大纲（Markdown，800–1500 字）：主线目标、主角成长阶梯、分卷或阶段目标、卷末升级或转折、关键伏笔与回收方向","style_guide":"文风档案（Markdown，300–600 字）：叙事视角、语言质感、节奏与句式、对话风格、描写密度、情绪处理、应避免的表达"}
所有键必须齐全且为非空字符串（title/genre/platform 可沿用当前项目），不要输出解释或 JSON 以外的文字。`

function demoSettings(project: SqlRow, idea: string) {
    const shortIdea = idea.replace(/\s+/g, ' ').trim().slice(0, 80)
    return {
        title: project.title || '未命名小说',
        genre: project.genre || '玄幻',
        platform: project.platform || '番茄小说',
        premise: `【演示故事基础】围绕「${shortIdea}」展开：主角原本过着普通的生活，却因一次意外被卷入更大的危机，必须在一次次选择中弄清真相、守住想守护的人。这是本地演示模式生成的占位内容，配置模型 API 后会按你的具体想法生成完整故事基础。`,
        world_bible: `## 世界结构\n【演示】以作者的想法为舞台背景，世界处于旧秩序松动、新规则尚未成形的前夜。\n\n## 力量 / 规则体系\n【演示】任何力量都有明确代价与限制，越强的手段越需要付出筹码。\n\n## 经济与资源\n【演示】关键资源被少数势力垄断，普通人只能依附或冒险。\n\n## 地理与势力\n【演示】故事围绕一处核心地点展开，至少存在两股目标冲突的势力。\n\n## 历史与禁忌\n【演示】曾发生过一次被刻意掩盖的重大事件，触碰相关禁忌会带来严重后果。`,
        story_outline: `## 核心主线\n【演示】主角从「${shortIdea}」出发，追查事件真相，并逐步发现背后更大的布局。\n\n## 第一卷 · 入局\n主角被卷入事件，结识盟友、树立第一个对手，在卷末获得关键线索并付出代价。\n\n## 第二卷 · 破局\n主角主动出击，揭开局部真相，同时发现自己一直信任的人另有立场。\n\n## 第三卷 · 定局\n主角直面幕后力量，以成长后的能力和选择解决核心矛盾，回收前期伏笔。`,
        style_guide: `视角：第三人称有限视角，跟随主角的感受与判断。\n叙事节奏：日常与危机交替，关键转折用短句加速。\n对话：人物说话有身份差异，避免所有人用同一种腔调。\n描写密度：适中，用动作和细节承载情绪。\n禁忌：避免旁白总结情绪、重复解释设定、无铺垫的强行反转。\n\n> 演示模式占位内容，配置模型 API 后会生成贴合你题材与想法的文风档案。`,
    }
}

function currentSettingsContext(project: SqlRow): SettingsContext {
    const rows = listWorldSettings(String(project.id))
    const pick = (category: WorldSettingCategory, limit: number) => worldSettingsToMarkdown(rows, category).slice(0, limit)
    return {
        title: requireString(project.title, '').slice(0, 120),
        genre: requireString(project.genre, '').slice(0, 60),
        platform: requireString(project.platform, '').slice(0, 60),
        premise: pick('basic', 2000),
        world_bible: pick('rules', 4000),
        story_outline: pick('outline', 4000),
        style_guide: pick('style', 2000),
    }
}

function characterGenerationContext(project: SqlRow, query: string, hits: SearchResult[]) {
    const characters = all(`SELECT name, role, profile, current_state_json, status
                            FROM characters WHERE project_id=? ORDER BY updated_at DESC LIMIT 40`, project.id)
    const entities = all(`SELECT entity_type, name, profile, current_state_json, status
                          FROM entities WHERE project_id=? ORDER BY updated_at DESC LIMIT 30`, project.id)
    const summaries = all(`SELECT number, title, summary FROM chapters
                           WHERE project_id=? AND summary<>'' ORDER BY number DESC LIMIT 10`, project.id).reverse()
    const events = all(`SELECT chapter_number, event_type, description, story_time FROM events
                        WHERE project_id=? AND canon_status='confirmed' ORDER BY chapter_number DESC LIMIT 20`, project.id).reverse()
    const section = (title: string, content: string) => `\n## ${title}\n${content.trim() || '（暂无）'}\n`
    const worldRows = listWorldSettings(String(project.id))
    const settingMarkdown = (category: WorldSettingCategory) => worldSettingsToMarkdown(worldRows, category)
    const out = [
        `# 小说项目：${project.title}`,
        `题材：${project.genre || '未定'} | 平台：${project.platform || '未定'}`,
        section('故事基础（故事简介）', settingMarkdown('basic')),
        section('世界观圣经', settingMarkdown('rules').slice(0, 12000)),
        section('全书 / 当前卷大纲', settingMarkdown('outline').slice(0, 6000)),
        section('已有人物档案', characters.map(row => {
            const state = fromJson<Record<string, unknown>>(row.current_state_json, {})
            return `- ${row.name}（${row.role || '未分类'}，状态=${row.status}）：${String(row.profile || '').slice(0, 400)}；当前状态=${JSON.stringify(state)}`
        }).join('\n')),
        section('重要实体（物品 / 地点 / 势力等）', entities.map(row => {
            const state = fromJson<Record<string, unknown>>(row.current_state_json, {})
            return `- [${row.entity_type}] ${row.name}（${row.status}）：${String(row.profile || '').slice(0, 300)}；当前状态=${JSON.stringify(state)}`
        }).join('\n')),
        section('最近十章摘要（按时间顺序）', summaries.map(row => `- 第 ${row.number} 章《${row.title}》：${row.summary}`).join('\n')),
        section('近期已确认事件', events.map(row => `- 第 ${row.chapter_number} 章 [${row.event_type}] ${row.description}${row.story_time ? `（故事时间：${row.story_time}）` : ''}`).join('\n')),
    ]
    if (query.trim()) {
        out.push(section(`关键词检索结果（关键词：${query.trim()}；自动关键词匹配，仅供参考，请核对来源）`, formatSearchHits(hits)))
    }
    return out.join('\n')
}

const characterPrompt = (context: string, query: string, instruction: string) => `请根据项目当前上下文，为这部小说设计人物。

【作者输入（身份、关系、关键词或数量要求）】
${query || '未填写。请根据故事大纲与已有角色缺口，自行设计 1–2 位对主线有价值的人物。'}

【补充要求】
${instruction || '无'}

【项目上下文】
${context}

【数量规则】
- 人物数量由作者输入决定：明确指定人数时严格照做；描述的是单个角色时只生成 1 人；描述的是一个群体或关系网时（例如「领主的亲戚」「主角的师门」），按剧情需要生成 2–4 位彼此关系呼应的人物。
- 除非作者明确要求，否则不要超过 4 位，最多 6 位，不要为凑数生成无关人物。

【设计要求】
- 新人物姓名不得与已有人物重名，也不得彼此重名；如果作者输入指向已有角色或势力，要合理建立关系，但不得改写已批准设定。
- 人物档案写清身份、外在特征、性格、目标与动机、秘密或矛盾、与主要人物关系、可推动的剧情作用；与世界观力量体系、社会结构、时间线一致。
- 上下文中未明确的事实可以合理补全，但不得与已批准设定冲突；与检索片段矛盾时以项目设定和更明确的上下文为准。
- role 使用简短定位（如 主角 / 配角 / 反派 / 导师 / 亲属 等）。
- status 只能是 alive、dead、unknown。
- aliases 为别名数组，没有则为空数组。
- current_state 使用中文键名（如 身份、所在位置、与主角关系、当前处境），所有值均为字符串。

只输出一个 JSON 对象：
{"characters":[{"name":"人物姓名","role":"配角","profile":"人物档案","aliases":[],"status":"alive","current_state":{"身份":"","所在位置":"","与主角关系":""}}]}`

function normalizeGeneratedCharacter(input: unknown): GeneratedCharacter | null {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null
    const source = input as Record<string, unknown>
    const name = requireString(source.name).trim().slice(0, 100)
    if (!name) return null
    const role = requireString(source.role).trim().slice(0, 60) || '配角'
    const profile = requireString(source.profile).trim().slice(0, 8000)
    const rawStatus = requireString(source.status).trim().toLowerCase()
    const status = rawStatus === 'dead' ? 'dead' : rawStatus === 'unknown' ? 'unknown' : 'alive'
    const aliases = Array.isArray(source.aliases)
        ? source.aliases.map(item => requireString(item).trim()).filter(Boolean).slice(0, 10)
        : []
    const state: Record<string, string> = {}
    if (source.current_state && typeof source.current_state === 'object' && !Array.isArray(source.current_state)) {
        for (const [rawKey, rawValue] of Object.entries(source.current_state as Record<string, unknown>)) {
            const key = String(rawKey).trim().slice(0, 60)
            const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue == null ? '' : String(rawValue).trim()
            if (key && value) state[key] = value.slice(0, 400)
        }
    }
    return {name, role, profile, aliases, status, current_state: state}
}

function parseGeneratedCharacters(raw: string): GeneratedCharacter[] {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    const tryParse = (text: string): unknown => {
        try {
            return JSON.parse(text)
        } catch {
            return undefined
        }
    }
    const candidates: unknown[] = []
    const objStart = cleaned.indexOf('{')
    const objEnd = cleaned.lastIndexOf('}')
    if (objStart >= 0 && objEnd > objStart) candidates.push(tryParse(cleaned.slice(objStart, objEnd + 1)))
    const arrStart = cleaned.indexOf('[')
    const arrEnd = cleaned.lastIndexOf(']')
    if (arrStart >= 0 && arrEnd > arrStart) candidates.push(tryParse(cleaned.slice(arrStart, arrEnd + 1)))
    let rawList: unknown[] | null = null
    for (const candidate of candidates) {
        if (Array.isArray(candidate)) {
            rawList = candidate
            break
        }
        if (candidate && typeof candidate === 'object') {
            const obj = candidate as Record<string, unknown>
            if (Array.isArray(obj.characters)) {
                rawList = obj.characters
                break
            }
            if (obj.character) {
                rawList = [obj.character]
                break
            }
        }
    }
    if (!rawList) fail('模型返回的人物 JSON 无法解析，请重试。', 502)
    const seen = new Set<string>()
    const out: GeneratedCharacter[] = []
    for (const item of rawList) {
        const character = normalizeGeneratedCharacter(item)
        if (!character || seen.has(character.name)) continue
        seen.add(character.name)
        out.push(character)
        if (out.length >= 6) break
    }
    if (!out.length) fail('模型没有返回有效的人物档案，请重试。', 502)
    return out
}

function demoGeneratedCharacters(query: string): GeneratedCharacter[] {
    const pluralHint = /(多个|几个|两位|两个|三位|三个|多位|一群|一对|亲戚|家族|师门|同门|兄弟|姐妹|众人|们)/.test(query)
    const base: GeneratedCharacter[] = [{
        name: '青衫客',
        role: '配角',
        profile: '【演示档案】一名来历不明的游历修士，言谈间对主角的处境似有深意，可作为推动主线剧情的引路者。配置模型 API 后可生成针对本书世界观与已有剧情的专属人物。',
        aliases: [],
        status: 'alive',
        current_state: {身份: '游历修士', 所在位置: '未定', 与主角关系: '待揭示'},
    }]
    if (pluralHint) {
        base.push({
            name: '素心居士',
            role: '配角',
            profile: '【演示档案】与青衫客有旧日渊源，性情沉静，掌握一段被刻意隐瞒的往事。用于演示一次生成多位人物候选的效果；配置模型 API 后会按上下文生成完整人物关系。',
            aliases: [],
            status: 'alive',
            current_state: {身份: '居士', 所在位置: '未定', 与主角关系: '潜在的知情者'},
        })
    }
    return base
}

function checkConsistency(projectId: string, chapter: SqlRow) {
    const warnings: SqlRow[] = []
    const deaths = all(`SELECT subject_id, description, chapter_number
                        FROM events
                        WHERE project_id = ?
                          AND canon_status = 'confirmed'
                          AND event_type IN ('character_death', 'death')
                          AND chapter_number < ?`, projectId, chapter.number)
    const people = all('SELECT id,name,aliases_json,status FROM characters WHERE project_id=?', projectId)
    for (const death of deaths) {
        const person = people.find(item => item.id === death.subject_id || item.name === death.subject_id)
        if (!person) continue
        const names = [person.name, ...fromJson<string[]>(person.aliases_json, [])]
        if (names.some(name => name && String(chapter.body).includes(name))) {
            warnings.push({
                level: 'high',
                type: 'possible_dead_character_appearance',
                message: `正文再次出现已确认死亡人物「${person.name}」（第 ${death.chapter_number} 章死亡）。请判断是否为回忆、幻象、化名或有明确复活机制。`,
                evidence: death.description,
                requires_human_review: true
            })
        }
    }
    if (!String(chapter.body || '').trim()) warnings.push({
        level: 'info',
        type: 'empty_body',
        message: '当前章节正文为空。',
        requires_human_review: false
    })
    const count = wordCount(chapter.body || '')
    if (count > 12000) warnings.push({
        level: 'info',
        type: 'long_chapter',
        message: `本章约 ${count} 字，建议检查是否存在场景重复或节奏拖沓。`,
        requires_human_review: true
    })
    return warnings
}

const toProjectResponse = (projectId: string) => {
    const project = projectById(projectId)
    const metrics = one('SELECT COUNT(*) AS chapter_count,COALESCE(SUM(word_count),0) AS total_words FROM chapters WHERE project_id=?', projectId)
    return {...project, chapter_count: metrics?.chapter_count || 0, total_words: metrics?.total_words || 0}
}

const DEMO_BODY = isDemoBody

function demoDraft(chapter: SqlRow) {
    return `【演示正文草稿｜第 ${chapter.number} 章】\n\n${chapter.title}\n\n眼前的局面并没有因为沉默而变得简单。主角先确认了周围的动静，又把此前得到的信息在心里重新梳理了一遍。眼下最重要的不是急着行动，而是弄清楚对方究竟想要什么。\n\n风从廊下穿过，带来一阵细微的声响。那声音很轻，却让他停住了脚步。有人来过，而且刻意留下了痕迹。\n\n他没有立刻拆穿，只把那件东西收好，转而提出一个看似无关的问题。对面的人回答得太快，反倒暴露了破绽。\n\n这一次，他终于确定，眼前的阻碍并非偶然。有人正在把他引向另一个方向，而真正的线索，恐怕还藏在更早之前。\n\n他抬起眼，做出了决定。无论对方下一步如何出招，他都不能再被动等待。\n\n> 演示模式：以上是用于体验编辑、保存和审稿流程的占位正文。`
}

async function streamModelText(system: string, prompt: string, maxTokens: number, signal?: AbortSignal): Promise<AsyncGenerator<string>> {
    const response = await llmRequest(system, prompt, {temperature: 0.9, maxTokens, stream: true, signal})
    if (!response.body || !response.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
        fail('模型接口没有返回 SSE，请确认中转站支持流式响应。', 502)
    }

    async function* read() {
        const reader = response.body!.getReader()
        const decoder = new TextDecoder()
        let pending = ''
        let finished = false
        let received = false
        try {
            while (true) {
                const {value, done} = await reader.read()
                if (done) break
                pending += decoder.decode(value, {stream: true})
                let boundary = pending.indexOf('\n\n')
                while (boundary >= 0) {
                    const block = pending.slice(0, boundary)
                    pending = pending.slice(boundary + 2)
                    const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
                    if (data === '[DONE]') {
                        finished = true;
                        break
                    }
                    if (data) {
                        let payload: any
                        try {
                            payload = JSON.parse(data)
                        } catch {
                            fail('模型返回了无效的 SSE 数据。', 502)
                        }
                        if (payload.error) fail('模型接口在生成过程中返回错误，请重试。', 502)
                        const choice = payload.choices?.[0]
                        const delta = choice?.delta?.content
                        if (typeof delta === 'string' && delta) {
                            received = true;
                            yield delta
                        }
                        if (choice?.finish_reason === 'stop') finished = true
                        else if (choice?.finish_reason) fail('模型提前停止了正文生成，请重试或缩短目标字数。', 502)
                    }
                    boundary = pending.indexOf('\n\n')
                }
                if (finished) break
            }
        } finally {
            await reader.cancel().catch(() => undefined)
        }
        if (!finished) fail('模型流式响应意外中断，请重试。', 502)
        if (!received) fail('模型未返回正文内容。', 502)
    }

    return read()
}

function bodyFingerprint(body: string) {
    return createHash('sha256').update(body, 'utf8').digest('hex')
}

function canUpdateCurrentState(updatedChapter: number | null, chapterNumber: number) {
    return updatedChapter == null || updatedChapter <= chapterNumber
}

function serializedStateValue(value: unknown) {
    return value == null ? '' : JSON.stringify(value)
}

const AUTO_CREATED_CHARACTER_PROFILES = ['由已批准的死亡事件创建，请补充人物档案。', '由已批准章节记忆提案创建，请补充人物档案。']
const AUTO_CREATED_ENTITY_PROFILE = '由已批准章节记忆提案创建，请补充档案。'

// 旧版模型常把“首次登场”的档案描述写进 change_type=\"introduced\"，这类变化只应补充 profile，不能当作状态项。
const PROFILE_CHANGE_TYPES = new Set([
    'introduced', 'introduction', 'intro', 'new', 'appearance', 'appeared', 'first_appearance', 'debut',
    '登场', '首次登场', '初次登场', '新登场', '出场', '首次出场', '初次出场', '首次出现', '初次出现', '新出现',
    '首次提及', '初次提及', 'profile', 'description', '档案', '档案描述', '简介', '描述', '外观', '外貌'
])

function isProfileChangeType(value: unknown) {
    const normalized = String(value || '').trim().toLowerCase()
    if (!normalized) return false
    if (PROFILE_CHANGE_TYPES.has(normalized)) return true
    return /^(intro|first.?appear|debut)/.test(normalized) || /^(首次|初次|新)(登场|出场|出现|提及)/.test(normalized)
}

function missingProfile(profile: unknown, placeholders: string[]) {
    const value = String(profile || '').trim()
    return !value || placeholders.includes(value)
}

function normalizeChangeEntry(change: any) {
    if (!change || typeof change !== 'object') return change
    const normalized = {...change}
    normalized.change_type = String(normalized.change_type ?? normalized.field ?? '').trim()
    normalized.before = String(normalized.before ?? '')
    normalized.after = String(normalized.after ?? '')
    normalized.evidence = String(normalized.evidence ?? '')
    normalized.profile = String(normalized.profile ?? '').trim()
    if (isProfileChangeType(normalized.change_type)) {
        if (!normalized.profile && normalized.after.trim()) normalized.profile = normalized.after.trim()
        normalized.before = ''
        normalized.after = ''
    }
    return normalized
}

function normalizeMemoryPayload<T extends Record<string, any>>(payload: T): T {
    const normalized: Record<string, any> = {...payload}
    for (const key of ['character_changes', 'entity_changes']) {
        if (Array.isArray(normalized[key])) normalized[key] = normalized[key].map(normalizeChangeEntry)
    }
    return normalized as T
}

function profileFromPayload(payload: any, kind: 'character' | 'entity', name: string) {
    const changes = kind === 'character' ? payload?.character_changes : payload?.entity_changes
    let profile = ''
    for (const change of changes || []) {
        if (!change || typeof change !== 'object') continue
        if (String(change.name || '').trim() !== name) continue
        const entry = normalizeChangeEntry(change)
        if (entry.profile) profile = entry.profile
    }
    return profile
}

/** 修复旧提案把“档案描述”写进 current_state（如 introduced）的记录：迁回 profile 并移除无效状态项。 */
function migrateLegacyProfileChanges() {
    const timestamp = now()
    const targets = [
        {table: 'characters', historyTable: 'character_state_history', foreignKey: 'character_id', placeholders: AUTO_CREATED_CHARACTER_PROFILES},
        {table: 'entities', historyTable: 'entity_state_history', foreignKey: 'entity_id', placeholders: [AUTO_CREATED_ENTITY_PROFILE]}
    ] as const
    transaction(() => {
        for (const target of targets) {
            for (const row of all(`SELECT * FROM ${target.table}`)) {
                const profile = String(row.profile || '').trim()
                if (!missingProfile(profile, [...target.placeholders])) continue
                const state = fromJson<Record<string, any>>(row.current_state_json, {})
                if (!state || typeof state !== 'object') continue
                const profileKeys = Object.keys(state).filter(key => isProfileChangeType(key))
                if (!profileKeys.length) continue
                const nextState = {...state}
                let nextProfile = ''
                for (const key of profileKeys) {
                    const value = String(nextState[key] ?? '').trim()
                    if (!nextProfile && value) nextProfile = value
                    delete nextState[key]
                }
                if (!nextProfile) continue
                run(`UPDATE ${target.table} SET profile=?,current_state_json=?,updated_at=? WHERE id=?`,
                    nextProfile, json(nextState), timestamp, row.id)
                const placeholders = profileKeys.map(() => '?').join(',')
                run(`DELETE FROM ${target.historyTable} WHERE ${target.foreignKey}=? AND field IN (${placeholders})`, row.id, ...profileKeys)
            }
        }
    })
}

migrateLegacyProfileChanges()

function statusFromValue(value: string, fallback: string) {
    const normalized = String(value || '').toLowerCase()
    if (['dead', 'deceased', '死亡', '已死亡'].includes(normalized) || normalized.includes('死亡')) return 'dead'
    if (['alive', '存活', '活着'].includes(normalized)) return 'alive'
    return fallback
}

/** 记录批准前会被新提案改动的正式记忆，供之后重新提取并批准时回滚。 */
function captureApplySnapshot(projectId: string, payload: any) {
    const characters: Record<string, SqlRow> = {}
    const entities: Record<string, SqlRow> = {}
    const foreshadowings: Record<string, SqlRow | null> = {}
    const characterNames = new Set<string>()
    const entityNames = new Set<string>()
    for (const ev of payload.events || []) if (ev?.subject_name) characterNames.add(String(ev.subject_name).trim())
    for (const change of payload.character_changes || []) if (change?.name) characterNames.add(String(change.name).trim())
    for (const change of payload.entity_changes || []) if (change?.name) entityNames.add(String(change.name).trim())
    characterNames.delete('');
    entityNames.delete('')
    for (const name of characterNames) {
        const row = one('SELECT * FROM characters WHERE project_id=? AND name=?', projectId, name)
        if (row) characters[row.id] = {
            existed: true,
            profile: row.profile,
            status: row.status,
            current_state_json: row.current_state_json,
            updated_chapter: row.updated_chapter
        }
    }
    for (const name of entityNames) {
        const row = one('SELECT * FROM entities WHERE project_id=? AND name=?', projectId, name)
        if (row) entities[row.id] = {
            existed: true,
            profile: row.profile,
            current_state_json: row.current_state_json,
            updated_chapter: row.updated_chapter
        }
    }
    const seenLabels = new Set<string>()
    for (const item of payload.foreshadowings || []) {
        const label = String(item?.label || '').trim()
        if (!label || seenLabels.has(label)) continue
        seenLabels.add(label)
        const row = one('SELECT * FROM foreshadowings WHERE project_id=? AND label=?', projectId, label)
        foreshadowings[label] = row ? {...row} : null
    }
    return {characters, entities, foreshadowings, characterNames: [...characterNames], entityNames: [...entityNames]}
}

/** 补充本次批准自动新建的人物/实体，保存为快照。 */
function finishApplySnapshot(projectId: string, snapshot: ReturnType<typeof captureApplySnapshot>) {
    const characters = {...snapshot.characters}
    const entities = {...snapshot.entities}
    const knownCharacterIds = new Set(Object.keys(characters))
    for (const name of snapshot.characterNames) {
        const row = one('SELECT id FROM characters WHERE project_id=? AND name=?', projectId, name)
        if (row && !knownCharacterIds.has(row.id)) {
            characters[row.id] = {existed: false}
            knownCharacterIds.add(row.id)
        }
    }
    const knownEntityIds = new Set(Object.keys(entities))
    for (const name of snapshot.entityNames) {
        const row = one('SELECT id FROM entities WHERE project_id=? AND name=?', projectId, name)
        if (row && !knownEntityIds.has(row.id)) {
            entities[row.id] = {existed: false}
            knownEntityIds.add(row.id)
        }
    }
    return {characters, entities, foreshadowings: snapshot.foreshadowings}
}

/** 重新批准同一章时，先撤销旧提案写入本章的正式记忆，避免旧事件/旧状态残留。 */
function rollbackApprovedMemory(projectId: string, chapter: SqlRow, proposal: SqlRow) {
    const timestamp = now()
    const oldPayload = fromJson<any>(proposal.payload_json, {})
    const snapshot = fromJson<any>(proposal.applied_snapshot_json, null)
    const charHistory = all('SELECT * FROM character_state_history WHERE chapter_id=?', chapter.id)
    const entityHistory = all('SELECT * FROM entity_state_history WHERE chapter_id=?', chapter.id)
    run('DELETE FROM events WHERE project_id=? AND chapter_id=?', projectId, chapter.id)
    run('DELETE FROM knowledge_changes WHERE project_id=? AND chapter_id=?', projectId, chapter.id)

    if (snapshot) {
        const charFields = new Map<string, Set<string>>()
        for (const row of charHistory) {
            if (!charFields.has(row.character_id)) charFields.set(row.character_id, new Set())
            charFields.get(row.character_id)!.add(row.field)
        }
        for (const [id, snap] of Object.entries<any>(snapshot.characters || {})) {
            const current = one('SELECT * FROM characters WHERE id=? AND project_id=?', id, projectId)
            if (!current) continue
            if (!snap.existed) {
                const otherHistory = one('SELECT COUNT(*) AS n FROM character_state_history WHERE character_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n || 0
                const expectedProfile = profileFromPayload(oldPayload, 'character', current.name)
                const autoProfile = AUTO_CREATED_CHARACTER_PROFILES.includes(current.profile) || (!!expectedProfile && current.profile === expectedProfile)
                if (current.updated_chapter === chapter.number && otherHistory === 0 && autoProfile) {
                    run('DELETE FROM characters WHERE id=?', id)
                }
            } else if (current.updated_chapter === chapter.number) {
                const fields = charFields.get(id) || new Set<string>()
                const state = fromJson<Record<string, any>>(current.current_state_json, {})
                const snapState = fromJson<Record<string, any>>(snap.current_state_json, {})
                let status = current.status
                for (const field of fields) {
                    if (Object.prototype.hasOwnProperty.call(snapState, field)) state[field] = snapState[field]
                    else delete state[field]
                    if (field === 'life_status' || field === 'status') status = snap.status
                }
                const expectedProfile = profileFromPayload(oldPayload, 'character', current.name)
                const profile = Object.prototype.hasOwnProperty.call(snap, 'profile') && expectedProfile && current.profile === expectedProfile ? snap.profile : current.profile
                run('UPDATE characters SET profile=?,status=?,current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?', profile, status, json(state), snap.updated_chapter, timestamp, id)
            } else if (Object.prototype.hasOwnProperty.call(snap, 'profile')) {
                const expectedProfile = profileFromPayload(oldPayload, 'character', current.name)
                if (expectedProfile && current.profile === expectedProfile) {
                    run('UPDATE characters SET profile=?,updated_at=? WHERE id=?', snap.profile, timestamp, id)
                }
            }
        }
        const entityFields = new Map<string, Set<string>>()
        for (const row of entityHistory) {
            if (!entityFields.has(row.entity_id)) entityFields.set(row.entity_id, new Set())
            entityFields.get(row.entity_id)!.add(row.field)
        }
        for (const [id, snap] of Object.entries<any>(snapshot.entities || {})) {
            const current = one('SELECT * FROM entities WHERE id=? AND project_id=?', id, projectId)
            if (!current) continue
            if (!snap.existed) {
                const otherHistory = one('SELECT COUNT(*) AS n FROM entity_state_history WHERE entity_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n || 0
                const expectedProfile = profileFromPayload(oldPayload, 'entity', current.name)
                const autoProfile = current.profile === AUTO_CREATED_ENTITY_PROFILE || (!!expectedProfile && current.profile === expectedProfile)
                if (current.updated_chapter === chapter.number && otherHistory === 0 && autoProfile) {
                    run('DELETE FROM entities WHERE id=?', id)
                }
            } else if (current.updated_chapter === chapter.number) {
                const fields = entityFields.get(id) || new Set<string>()
                const state = fromJson<Record<string, any>>(current.current_state_json, {})
                const snapState = fromJson<Record<string, any>>(snap.current_state_json, {})
                for (const field of fields) {
                    if (Object.prototype.hasOwnProperty.call(snapState, field)) state[field] = snapState[field]
                    else delete state[field]
                }
                const expectedProfile = profileFromPayload(oldPayload, 'entity', current.name)
                const profile = Object.prototype.hasOwnProperty.call(snap, 'profile') && expectedProfile && current.profile === expectedProfile ? snap.profile : current.profile
                run('UPDATE entities SET profile=?,current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?', profile, json(state), snap.updated_chapter, timestamp, id)
            } else if (Object.prototype.hasOwnProperty.call(snap, 'profile')) {
                const expectedProfile = profileFromPayload(oldPayload, 'entity', current.name)
                if (expectedProfile && current.profile === expectedProfile) {
                    run('UPDATE entities SET profile=?,updated_at=? WHERE id=?', snap.profile, timestamp, id)
                }
            }
        }
        for (const [label, snap] of Object.entries<any>(snapshot.foreshadowings || {})) {
            const current = one('SELECT * FROM foreshadowings WHERE project_id=? AND label=?', projectId, label)
            if (!current) continue
            if (!snap) {
                if (current.introduced_chapter === chapter.number && (current.updated_chapter == null || current.updated_chapter === chapter.number)) {
                    run('DELETE FROM foreshadowings WHERE id=?', current.id)
                }
            } else if (current.updated_chapter === chapter.number || current.introduced_chapter !== snap.introduced_chapter) {
                if (current.updated_chapter == null || current.updated_chapter === chapter.number) {
                    run('UPDATE foreshadowings SET description=?,introduced_chapter=?,planned_payoff=?,status=?,updated_chapter=?,updated_at=? WHERE id=?',
                        snap.description, snap.introduced_chapter, snap.planned_payoff, snap.status, snap.updated_chapter, snap.updated_at, current.id)
                }
            }
        }
    } else {
        // 旧版已批准提案没有快照：依据本章历史记录和提案内容尽力回滚。
        const affectedCharacterIds = new Set(charHistory.map(row => row.character_id as string))
        for (const id of affectedCharacterIds) {
            const current = one('SELECT * FROM characters WHERE id=? AND project_id=?', id, projectId)
            if (!current) continue
            const rows = charHistory.filter(row => row.character_id === id)
            const otherHistory = one('SELECT COUNT(*) AS n FROM character_state_history WHERE character_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n || 0
            const expectedProfile = profileFromPayload(oldPayload, 'character', current.name)
            const autoProfile = AUTO_CREATED_CHARACTER_PROFILES.includes(current.profile) || (!!expectedProfile && current.profile === expectedProfile)
            if (otherHistory === 0 && autoProfile && (current.updated_chapter == null || current.updated_chapter <= chapter.number)) {
                run('DELETE FROM characters WHERE id=?', id)
                continue
            }
            if (current.updated_chapter != null && current.updated_chapter > chapter.number) continue
            const state = fromJson<Record<string, any>>(current.current_state_json, {})
            let status = current.status
            for (const row of rows) {
                if (['life_status', 'status'].includes(row.field)) status = statusFromValue(row.before_value, status)
                if (row.before_value) state[row.field] = row.before_value
                else delete state[row.field]
            }
            const prevUpdated = one('SELECT MAX(chapter_number) AS n FROM character_state_history WHERE character_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n
            run('UPDATE characters SET status=?,current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?',
                status, json(state), prevUpdated && prevUpdated > 0 ? prevUpdated : null, timestamp, id)
        }
        const affectedEntityIds = new Set(entityHistory.map(row => row.entity_id as string))
        for (const id of affectedEntityIds) {
            const current = one('SELECT * FROM entities WHERE id=? AND project_id=?', id, projectId)
            if (!current) continue
            const rows = entityHistory.filter(row => row.entity_id === id)
            const otherHistory = one('SELECT COUNT(*) AS n FROM entity_state_history WHERE entity_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n || 0
            const expectedProfile = profileFromPayload(oldPayload, 'entity', current.name)
            const autoProfile = current.profile === AUTO_CREATED_ENTITY_PROFILE || (!!expectedProfile && current.profile === expectedProfile)
            if (otherHistory === 0 && autoProfile && (current.updated_chapter == null || current.updated_chapter <= chapter.number)) {
                run('DELETE FROM entities WHERE id=?', id)
                continue
            }
            if (current.updated_chapter != null && current.updated_chapter > chapter.number) continue
            const state = fromJson<Record<string, any>>(current.current_state_json, {})
            for (const row of rows) {
                if (row.before_value) state[row.field] = row.before_value
                else delete state[row.field]
            }
            const prevUpdated = one('SELECT MAX(chapter_number) AS n FROM entity_state_history WHERE entity_id=? AND (chapter_id IS NULL OR chapter_id<>?)', id, chapter.id)?.n
            run('UPDATE entities SET current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?',
                json(state), prevUpdated && prevUpdated > 0 ? prevUpdated : null, timestamp, id)
        }
        const seenLabels = new Set<string>()
        for (const item of oldPayload.foreshadowings || []) {
            const label = String(item?.label || '').trim()
            if (!label || seenLabels.has(label)) continue
            seenLabels.add(label)
            const current = one('SELECT * FROM foreshadowings WHERE project_id=? AND label=?', projectId, label)
            if (current && current.introduced_chapter === chapter.number && (current.updated_chapter == null || current.updated_chapter === chapter.number)) {
                run('DELETE FROM foreshadowings WHERE id=?', current.id)
            }
        }
    }
    run('DELETE FROM character_state_history WHERE chapter_id=?', chapter.id)
    run('DELETE FROM entity_state_history WHERE chapter_id=?', chapter.id)
}

// ---------- Request dispatcher ----------
export async function dispatchApi(method: string, segments: string[], body: any = {}): Promise<any> {
    const route = segments.join('/')
    const verb = method.toUpperCase()

    if (route === 'health' && verb === 'GET') {
        return {
            status: 'ok', app: 'Novel Studio', version: '0.3.0', llm_configured: LLM_ENABLED,
            llm_model: LLM_MODEL || '未配置模型', llm_protocol: process.env.LLM_API_FORMAT || 'openai-chat-completions',
            llm_base_url_configured: Boolean(LLM_BASE_URL), mode: LLM_ENABLED ? 'api' : 'demo', data_dir: DATA_DIR
        }
    }
    if (route === 'llm/test' && verb === 'POST') {
        if (!LLM_ENABLED) fail('模型接口未配置完整，请检查 LLM_BASE_URL、LLM_API_KEY、LLM_MODEL。', 400)
        const reply = await llmGenerate('你是连通性测试助手。只需按用户要求回复，不要添加解释。', '请只回复：Novel Studio API OK', {
            temperature: 0,
            maxTokens: 32
        })
        return {status: 'ok', model: LLM_MODEL, reply}
    }
    const workbenchResult = await dispatchWorkbenchApi(verb, segments, body)
    if (workbenchResult !== undefined) return workbenchResult
    if (route === 'methodologies' && verb === 'GET') return listMethodologies()
    if (route === 'methodologies' && verb === 'POST') {
        const title = requireString(body.title).trim()
        if (!title || title.length > 120) fail('方法论标题不能为空且不能超过 120 个字符')
        const content = requireString(body.content).trim()
        if (!content || content.length > 12000) fail('创作指导不能为空且不能超过 12000 个字符')
        const genres = Array.isArray(body.genres) ? body.genres.map((g: any) => String(g).trim()).filter(Boolean) : []
        const id = makeId('meth'), timestamp = now()
        const nextOrder = (one('SELECT COALESCE(MAX(sort_order), -1) AS m FROM methodologies')?.m ?? -1) + 1
        run(`INSERT INTO methodologies(id,title,category,genres_json,summary,source_note,content,enabled,is_builtin,sort_order,created_at,updated_at)
             VALUES(?,?,?,?,?,?,?,?,0,?,?,?)`,
            id, title, String(body.category || '自定义方法').trim(), json(genres), String(body.summary || '').trim(),
            String(body.source_note || '').trim(), content, body.enabled == null ? 1 : Number(Boolean(body.enabled)), nextOrder, timestamp, timestamp)
        return listMethodologies().find(item => item.id === id)
    }
    if (segments[0] === 'methodologies' && segments[1] && segments.length === 2 && verb === 'PATCH') {
        const existing = one('SELECT * FROM methodologies WHERE id=?', segments[1])
        if (!existing) fail('方法论条目不存在', 404)
        if (body.title != null && (!String(body.title).trim() || String(body.title).length > 120)) fail('方法论标题不能为空且不能超过 120 个字符')
        if (body.content != null && (!String(body.content).trim() || String(body.content).length > 12000)) fail('创作指导不能为空且不能超过 12000 个字符')
        const updates: Record<string, any> = {}
        for (const key of ['title', 'category', 'summary', 'source_note', 'content']) {
            if (!Object.hasOwn(body, key)) continue
            const value = body[key]
            updates[key] = value == null ? '' : (key === 'content' ? value : String(value).trim())
        }
        if (Object.hasOwn(body, 'enabled')) updates.enabled = Number(Boolean(body.enabled))
        if (Object.hasOwn(body, 'genres')) updates.genres_json = json(Array.isArray(body.genres) ? body.genres.map((g: any) => String(g).trim()).filter(Boolean) : [])
        if (Object.keys(updates).length) {
            const columns = Object.keys(updates).map(key => `${key}=?`).join(',')
            run(`UPDATE methodologies SET ${columns}, updated_at=? WHERE id=?`, ...Object.values(updates), now(), segments[1])
        }
        return listMethodologies().find(item => item.id === segments[1])
    }
    if (segments[0] === 'methodologies' && segments[1] && segments.length === 2 && verb === 'DELETE') {
        const existing = one('SELECT * FROM methodologies WHERE id=?', segments[1])
        if (!existing) fail('方法论条目不存在', 404)
        run('DELETE FROM methodologies WHERE id=?', segments[1])
        return {deleted: true}
    }
    if (route === 'projects' && verb === 'GET') {
        return all(`SELECT p.*,
                           (SELECT COUNT(*) FROM chapters c WHERE c.project_id = p.id) AS chapter_count,
                           (SELECT COALESCE(SUM(word_count), 0)
                            FROM chapters c
                            WHERE c.project_id = p.id)                                 AS total_words
                    FROM projects p
                    ORDER BY p.updated_at DESC`)
            .map(item => ({...item, is_demo: Boolean(item.is_demo)}))
    }
    if (route === 'demo' && verb === 'POST') {
        const projectId = makeId('demo'), chapterId = makeId('ch'), timestamp = now()
        transaction(() => {
            run('INSERT INTO projects(id,title,genre,premise,is_demo,created_at,updated_at) VALUES(?,?,?,?,1,?,?)', projectId, '雾港来信 · 示例项目', '悬疑', '年轻的航海学徒林舟顺着一封无署名信，寻找失踪船长留下的线索。', timestamp, timestamp)
            seedWorldSettings(projectId, {basic: '年轻的航海学徒林舟顺着一封无署名信，寻找失踪船长留下的线索。'})
            run('INSERT INTO chapters(id,project_id,number,title,outline,body,status,word_count,created_at,updated_at) VALUES(?,?,1,?,?,?,?,?,?,?)', chapterId, projectId, '旧灯塔的钥匙', '林舟循信找到铜钥匙，发现它与失踪船长有关。', DEMO_BODY, 'draft', wordCount(DEMO_BODY), timestamp, timestamp)
            updateFts(chapterById(projectId, chapterId))
        })
        const project = projectById(projectId)
        saveProjectFiles(project)
        saveChapterFile(projectId, chapterById(projectId, chapterId))
        return project
    }
    if (route === 'projects' && verb === 'POST') {
        const title = requireString(body.title).trim()
        if (!title || title.length > 120) fail('小说名称必填，且不能超过 120 个字符。')
        const projectId = makeId('novel'), timestamp = now()
        run('INSERT INTO projects(id,title,genre,platform,target_words,premise,world_bible,style_guide,story_outline,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
            projectId, title, body.genre ?? '玄幻', body.platform ?? '番茄小说', Number(body.target_words ?? 2000000),
            '', '', '', '', timestamp, timestamp)
        seedWorldSettings(projectId, {
            basic: requireString(body.premise),
            rules: requireString(body.world_bible),
        })
        const project = projectById(projectId)
        saveProjectFiles(project)
        return project
    }

    const projectId = segments[1]
    if (segments[0] === 'projects' && projectId) {
        if (segments.length === 2 && verb === 'GET') {
            const project = projectById(projectId)
            const chapters = all('SELECT * FROM chapters WHERE project_id=? ORDER BY number', projectId)
            return {
                ...project,
                chapter_count: chapters.length,
                total_words: chapters.reduce((sum, c) => sum + c.word_count, 0),
                chapters
            }
        }
        if (segments.length === 2 && verb === 'PATCH') {
            const allowed = ['title', 'genre', 'platform', 'target_words']
            const entries = Object.entries(body).filter(([key]) => allowed.includes(key))
            if (entries.some(([, value]) => value == null)) fail('项目字段不能设置为 null', 400)
            if (entries.length) {
                projectById(projectId)
                const assignments = entries.map(([key]) => `${key}=?`).join(',')
                run(`UPDATE projects
                     SET ${assignments},
                         updated_at=?
                     WHERE id = ?`, ...entries.map(([, value]) => value), now(), projectId)
            }
            const project = projectById(projectId)
            saveProjectFiles(project)
            return project
        }
        if (segments.length === 2 && verb === 'DELETE') {
            const project = projectById(projectId)
            const dir = safeProjectDir(projectId)
            run('DELETE FROM chapter_fts WHERE project_id=?', projectId)
            run('DELETE FROM projects WHERE id=?', projectId)
            try {
                rmSync(dir, {recursive: true, force: true})
            } catch { /* 磁盘清理尽力而为 */
            }
            return {deleted: true, id: projectId}
        }
        if (segments[2] === 'chapters' && segments.length === 3 && verb === 'GET') {
            projectById(projectId)
            return all('SELECT * FROM chapters WHERE project_id=? ORDER BY number', projectId)
        }
        if (segments[2] === 'chapters' && segments.length === 3 && verb === 'POST') {
            projectById(projectId)
            const id = makeId('ch'), timestamp = now()
            const number = Number(one('SELECT COALESCE(MAX(number),0)+1 AS next_no FROM chapters WHERE project_id=?', projectId)?.next_no || 1)
            run('INSERT INTO chapters(id,project_id,number,title,outline,body,summary,status,word_count,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
                id, projectId, number, requireString(body.title, '未命名章节'), requireString(body.outline), '', '', 'planning', 0, timestamp, timestamp)
            const chapter = chapterById(projectId, id)
            updateFts(chapter)
            const markdownPath = saveChapterFile(projectId, chapter)
            return {...chapter, markdown_path: markdownPath}
        }
        if (segments[2] === 'chapters' && segments[3] && segments.length === 4 && verb === 'GET') return chapterById(projectId, segments[3])
        if (segments[2] === 'chapters' && segments[3] && segments.length === 4 && verb === 'PATCH') {
            const chapterId = segments[3]
            const data = Object.fromEntries(Object.entries(body).filter(([key]) => ['title', 'outline', 'body', 'summary', 'status'].includes(key)))
            for (const [key, value] of Object.entries(data)) if (value == null) fail(`${key} 不能为 null`, 400)
            const result = transaction(() => {
                const chapter = chapterById(projectId, chapterId)
                if (body.expected_revision && body.expected_revision !== chapter.updated_at) fail('章节已更新，请重新加载后再应用生成内容。', 409)
                const nextBody = data.body !== undefined ? data.body : chapter.body
                // 状态自动推导：正文从无到有（或仍是空纲）→ 草稿
                let status = data.status !== undefined ? data.status : chapter.status
                if (String(nextBody || '').trim() && status === 'planning') status = 'draft'
                if (Object.entries(data).some(([key, value]) => chapter[key] !== value) || status !== chapter.status) {
                    const updated: SqlRow = {
                        ...chapter, ...data, status,
                        word_count: wordCount(nextBody),
                        updated_at: new Date(Math.max(Date.now(), new Date(chapter.updated_at).getTime() + 1)).toISOString()
                    }
                    run('UPDATE chapters SET title=?,outline=?,body=?,summary=?,status=?,word_count=?,updated_at=? WHERE id=? AND project_id=?',
                        updated.title, updated.outline, updated.body, updated.summary, updated.status, updated.word_count, updated.updated_at, chapterId, projectId)
                    updateFts(updated)
                    return updated
                }
                return chapter
            })
            return {...result, markdown_path: saveChapterFile(projectId, result)}
        }

        if (segments[2] === 'chapters' && segments[3] && segments[4]) {
            const chapterId = segments[3], action = segments[4]
            const project = projectById(projectId)
            const chapter = chapterById(projectId, chapterId)
            const isDemo = Boolean(project.is_demo) || !LLM_ENABLED
            if (action === 'generate-outline' && verb === 'POST') {
                const context = isDemo ? '' : buildContext(projectId, chapterId, `${chapter.title} ${requireString(body.instruction)}`)
                let outline: any
                if (isDemo) outline = {
                    goal: '主角追查上一章留下的线索，为此承担一次具体代价。',
                    beats: ['主角检查线索，发现它指向一个正在被清理的现场。', '看守阻止主角靠近，主角用手中的情报换取短暂通行。', '主角找到被藏起来的记录，却同时暴露了自己的身份。'],
                    ending: '记录里出现了熟人的名字，而对方已经赶到了现场。'
                }
                else {
                    const raw = await llmGenerate(SYSTEM_PLANNER, outlinePrompt(context, chapter, requireString(body.instruction)), {
                        temperature: 0.75,
                        // 推理类模型会先输出 reasoning_content 再输出 content，推理 token 也计入 max_tokens，
                        // 需要比普通模型更大的余量，否则还没写到 content 就被截断。
                        maxTokens: 5000
                    })
                    outline = parseModelJson<any>(raw, '章纲')
                    if (!outline.goal || !Array.isArray(outline.beats) || outline.beats.length < 3 || !outline.ending) fail('模型返回的短章纲格式不正确，请重试。', 502)
                }
                return {
                    text: `## 本章目标\n${outline.goal}\n\n## 情节节拍\n${outline.beats.map((beat: string, index: number) => `${index + 1}. ${beat}`).join('\n')}\n\n## 结尾\n${outline.ending}`,
                    outline,
                    source_revision: chapter.updated_at,
                    is_demo: isDemo
                }
            }
            if (action === 'generate-draft' && verb === 'POST') {
                if (!String(chapter.outline || '').trim()) fail('请先填写或生成章节纲要', 400)
                const context = isDemo ? '' : buildContext(projectId, chapterId, chapterIntentQuery(chapter), {methodology: true, outline: false})
                const targetWords = Math.max(300, Math.min(10000, Number(body.target_words || 2500)))
                const text = isDemo ? demoDraft(chapter) : await llmGenerate(SYSTEM_AUTHOR, draftPrompt(context, chapter, requireString(body.instruction), targetWords), {
                    temperature: 0.9,
                    maxTokens: targetWords * 2
                })
                return {
                    text,
                    is_demo: isDemo,
                    context_chars: context.length,
                    model: isDemo ? 'demo' : LLM_MODEL,
                    source_revision: chapter.updated_at
                }
            }
            if (action === 'draft-prompt' && verb === 'POST') {
                // 预览正文生成的完整入参（system + user）。始终使用真实上下文（与是否配置 API 无关），
                // 便于未配置 API 的作者复制到网页版 AI 中使用，同时可核对方法论是否生效。
                const targetWords = Math.max(300, Math.min(10000, Number(body.target_words || 2500)))
                const context = project.is_demo ? '' : buildContext(projectId, chapterId, chapterIntentQuery(chapter), {methodology: true, outline: false})
                const prompt = draftPrompt(context, chapter, requireString(body.instruction), targetWords)
                return {system: SYSTEM_AUTHOR, user: prompt, model: LLM_MODEL || '未配置模型', llm_configured: LLM_ENABLED}
            }
            if (action === 'fill-fragment' && verb === 'POST') {
                const bodyText = requireString(body.body).trim()
                if (!bodyText) fail('正文为空，无法填充片段', 400)
                const match = bodyText.match(/\{([\s\S]*?)\}/)
                if (!match || !match[1].trim()) fail('正文中没有用 {} 标注的待补写片段，请先写入一段形如 {写作要求} 的占位。', 400)
                const instruction = match[1].trim()
                const context = isDemo ? '' : buildContext(projectId, chapterId, chapterIntentQuery(chapter), {methodology: true})
                const text = isDemo
                    ? '【演示片段】这里将按花括号内的写作要求补写一段与上下文自然衔接的正文。配置模型 API 后可生成针对性内容。'
                    : await llmGenerate(SYSTEM_FILL, fillPrompt(context, bodyText, instruction), {temperature: 0.9, maxTokens: 4000})
                return {fragment: text, instruction, is_demo: isDemo, source_revision: chapter.updated_at}
            }
            if (action === 'review' && verb === 'POST') {
                if (!String(chapter.body || '').trim()) fail('章节正文为空', 400)
                const context = buildContext(projectId, chapterId, chapterIntentQuery(chapter), {outline: false})
                const warnings = checkConsistency(projectId, chapter)
                const review = isDemo
                    ? '## 演示审查结果\n\n本次审查使用演示规则。正式审查时建议依次检查：\n1. 本章目标是否清晰，是否有真正阻碍；\n2. 人物是否基于自己的动机行动；\n3. 是否产生新信息或改变局势；\n4. 情绪是否有铺垫和反馈；\n5. 结尾是否自然推动下一章；\n6. 是否重复解释、重复描写或用旁白替代场景。\n\n演示模式只展示规则提示，不代表本章通过质量审查。'
                    : await llmGenerate(SYSTEM_EDITOR, reviewPrompt(context, chapter), {temperature: 0.35})
                if (['planning', 'draft'].includes(String(chapter.status))) {
                    run('UPDATE chapters SET status=?,updated_at=? WHERE id=?', 'reviewed', now(), chapterId)
                }
                return {review, warnings, is_demo: isDemo}
            }
            if (action === 'extract-memory' && verb === 'POST') {
                if (!String(chapter.body || '').trim()) fail('章节正文为空', 400)
                const fingerprint = bodyFingerprint(chapter.body)
                let payload: any
                if (isDemo) {
                    const text = String(chapter.body).replace(/\s+/g, ' ').trim()
                    payload = {
                        summary: text.slice(0, 260) + (text.length > 260 ? '……' : ''),
                        story_time: '',
                        locations: [],
                        events: [],
                        character_changes: [],
                        entity_changes: [],
                        foreshadowings: [],
                        knowledge_changes: [],
                        emotional_beats: [],
                        uncertainties: ['此提案由本地演示逻辑生成，未使用模型。']
                    }
                    if (project.is_demo && chapter.body === DEMO_BODY) {
                        payload.events = [{
                            event_type: 'discovery',
                            subject_name: '林舟',
                            description: '林舟在旧灯塔找到了铜钥匙。'
                        }]
                        payload.entity_changes = [{
                            name: '铜钥匙',
                            entity_type: 'item',
                            change_type: '持有者',
                            before: '',
                            after: '林舟',
                            evidence: '林舟在旧灯塔找到了铜钥匙。'
                        }]
                        payload.knowledge_changes = [{
                            character_name: '林舟',
                            fact: '铜钥匙能打开档案室。',
                            source: '守塔人'
                        }]
                    }
                } else {
                    const context = buildContext(projectId, chapterId, chapterIntentQuery(chapter))
                    payload = parseModelJson<any>(await llmGenerate(SYSTEM_MEMORY, memoryPrompt(context, chapter), {temperature: 0.2}), '记忆')
                    for (const key of ['summary', 'events', 'character_changes', 'entity_changes', 'foreshadowings', 'knowledge_changes', 'uncertainties']) {
                        if (payload[key] == null) payload[key] = key === 'summary' ? '' : []
                    }
                }
                payload = normalizeMemoryPayload(payload)
                const proposalId = makeId('mem'), timestamp = now()
                transaction(() => {
                    const current = chapterById(projectId, chapterId)
                    if (bodyFingerprint(current.body) !== fingerprint) fail('章节正文已变化，请重新提取记忆', 409)
                    run('INSERT INTO memory_proposals(id,project_id,chapter_id,payload_json,status,created_at,body_fingerprint,is_demo) VALUES(?,?,?,?,?,?,?,?)', proposalId, projectId, chapterId, json(payload), 'pending', timestamp, fingerprint, isDemo ? 1 : 0)
                })
                const proposalDir = path.join(safeProjectDir(projectId), 'memory', 'proposals')
                mkdirSync(proposalDir, {recursive: true})
                writeFileSync(path.join(proposalDir, `${proposalId}.json`), JSON.stringify(payload, null, 2), 'utf8')
                return {id: proposalId, payload, status: 'pending', is_demo: isDemo}
            }
        }

        if (segments[2] === 'memory' && segments[3] === 'proposals' && segments.length === 4 && verb === 'GET') {
            projectById(projectId)
            return all('SELECT * FROM memory_proposals WHERE project_id=? ORDER BY created_at DESC', projectId)
                .map(item => ({...item, payload: fromJson(item.payload_json, {}), is_demo: Boolean(item.is_demo)}))
        }
        if (segments[2] === 'memory' && segments[3] === 'proposals' && segments[4] && segments[5] && verb === 'POST') {
            const proposalId = segments[4], action = segments[5]
            if (action === 'reject') {
                const existing = one('SELECT * FROM memory_proposals WHERE id=? AND project_id=?', proposalId, projectId)
                if (!existing) fail('记忆提案不存在', 404)
                if (existing.status !== 'pending') fail('该提案已经处理', 409)
                run("UPDATE memory_proposals SET status='rejected',reviewed_at=? WHERE id=? AND project_id=? AND status='pending'", now(), proposalId, projectId)
                return {status: 'rejected', chapter_id: existing.chapter_id}
            }
            if (action === 'approve') {
                const approved = transaction(() => {
                    const proposal = one('SELECT * FROM memory_proposals WHERE id=? AND project_id=?', proposalId, projectId)
                    if (!proposal) fail('记忆提案不存在', 404)
                    if (proposal.status !== 'pending') fail('该提案已经处理', 409)
                    const project = projectById(projectId)
                    if (proposal.is_demo && !project.is_demo) fail('普通项目不能批准演示提案，请配置模型后重新提取记忆', 409)
                    const chapter = chapterById(projectId, proposal.chapter_id)
                    if (proposal.body_fingerprint !== bodyFingerprint(chapter.body)) fail('提案对应的章节正文无法验证或已变化，请重新提取记忆', 409)
                    const previousApproved = one("SELECT * FROM memory_proposals WHERE project_id=? AND chapter_id=? AND status='approved' LIMIT 1", projectId, chapter.id)
                    if (previousApproved) {
                        rollbackApprovedMemory(projectId, chapter, previousApproved)
                        run("UPDATE memory_proposals SET status='superseded' WHERE id=?", previousApproved.id)
                    }
                    const payload = normalizeMemoryPayload(fromJson<any>(proposal.payload_json, {}))
                    const timestamp = now()
                    const snapshot = captureApplySnapshot(projectId, payload)
                    run('UPDATE chapters SET summary=?,status=?,updated_at=? WHERE id=?', payload.summary || '', 'published', timestamp, chapter.id)

                    for (const ev of payload.events || []) {
                        const subjectName = String(ev.subject_name || '').trim()
                        let subject = subjectName ? one('SELECT * FROM characters WHERE project_id=? AND name=?', projectId, subjectName) : undefined
                        let subjectId = subject ? subject.id : subjectName
                        let eventType = ev.event_type || 'story_event'
                        const isDeath = ['death', 'dead', 'killed', 'murder'].some(token => String(eventType).toLowerCase().includes(token)) || ['死亡', '击杀', '身亡'].some(token => String(eventType).includes(token))
                        if (isDeath) {
                            eventType = 'character_death'
                            if (subjectName) {
                                let previousStatus = ''
                                if (subject) {
                                    if (canUpdateCurrentState(subject.updated_chapter, chapter.number)) {
                                        previousStatus = subject.status
                                        const oldState = fromJson<Record<string, any>>(subject.current_state_json, {})
                                        oldState.life_status = 'dead'
                                        run("UPDATE characters SET status='dead',current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?", json(oldState), chapter.number, timestamp, subject.id)
                                    }
                                } else {
                                    subjectId = makeId('char')
                                    run('INSERT INTO characters(id,project_id,name,role,profile,current_state_json,status,updated_chapter,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', subjectId, projectId, subjectName, '待补充', '由已批准的死亡事件创建，请补充人物档案。', json({life_status: 'dead'}), 'dead', chapter.number, timestamp)
                                }
                                run('INSERT INTO character_state_history(id,character_id,chapter_id,chapter_number,field,before_value,after_value,evidence,created_at) VALUES(?,?,?,?,?,?,?,?,?)', makeId('cstate'), subjectId, chapter.id, chapter.number, 'life_status', previousStatus, 'dead', ev.evidence || ev.description || '', timestamp)
                            }
                        }
                        run('INSERT INTO events(id,project_id,chapter_id,chapter_number,event_type,subject_id,description,story_time,canon_status,payload_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', makeId('evt'), projectId, chapter.id, chapter.number, eventType, subjectId, ev.description || '', ev.story_time || payload.story_time || '', 'confirmed', json(ev), timestamp)
                    }
                    for (const change of payload.character_changes || []) {
                        const name = String(change.name || '').trim()
                        if (!name) continue
                        const changeType = String(change.change_type || '').trim()
                        const profileOnly = isProfileChangeType(changeType)
                        const field = changeType || 'state'
                        const beforeValue = String(change.before ?? ''), afterValue = String(change.after ?? '')
                        const profileValue = String(change.profile ?? '').trim()
                        const existing = one('SELECT * FROM characters WHERE project_id=? AND name=?', projectId, name)
                        const characterId = existing ? existing.id : makeId('char')
                        if (existing && canUpdateCurrentState(existing.updated_chapter, chapter.number)) {
                            const state = fromJson<Record<string, any>>(existing.current_state_json, {})
                            const stateChanged = !profileOnly && !!afterValue
                            if (stateChanged) state[field] = afterValue
                            let status = existing.status
                            if (stateChanged && ['life_status', 'status'].includes(field)) {
                                const normalized = afterValue.toLowerCase()
                                if (['dead', 'deceased', '死亡', '已死亡'].includes(normalized) || normalized.includes('死亡')) status = 'dead'
                                else if (['alive', '存活', '活着'].includes(normalized)) status = 'alive'
                            }
                            const fillProfile = !!profileValue && missingProfile(existing.profile, AUTO_CREATED_CHARACTER_PROFILES)
                            if (stateChanged || fillProfile) {
                                run('UPDATE characters SET profile=?,current_state_json=?,status=?,updated_chapter=?,updated_at=? WHERE id=?',
                                    fillProfile ? profileValue : existing.profile, json(state), status,
                                    stateChanged ? chapter.number : existing.updated_chapter, timestamp, characterId)
                            }
                        } else if (!existing) {
                            const normalized = afterValue.toLowerCase()
                            const status = !profileOnly && ['life_status', 'status'].includes(field) && (['dead', 'deceased', '死亡', '已死亡'].includes(normalized) || normalized.includes('死亡')) ? 'dead' : 'alive'
                            const state = !profileOnly && afterValue ? {[field]: afterValue} : {}
                            run('INSERT INTO characters(id,project_id,name,role,profile,current_state_json,status,updated_chapter,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
                                characterId, projectId, name, '待补充', profileValue || '由已批准章节记忆提案创建，请补充人物档案。', json(state), status, chapter.number, timestamp)
                        }
                        if (!profileOnly) {
                            const historyBefore = existing && ['life_status', 'status'].includes(field) ? existing.status : beforeValue
                            run('INSERT INTO character_state_history(id,character_id,chapter_id,chapter_number,field,before_value,after_value,evidence,created_at) VALUES(?,?,?,?,?,?,?,?,?)', makeId('cstate'), characterId, chapter.id, chapter.number, field, historyBefore, afterValue, change.evidence || '', timestamp)
                        }
                    }
                    for (const change of payload.entity_changes || []) {
                        const name = String(change.name || '').trim()
                        if (!name) continue
                        const changeType = String(change.change_type || '').trim()
                        const profileOnly = isProfileChangeType(changeType)
                        const field = changeType || 'state'
                        const beforeValue = String(change.before ?? ''), afterValue = String(change.after ?? '')
                        const profileValue = String(change.profile ?? '').trim()
                        const existing = one('SELECT * FROM entities WHERE project_id=? AND name=?', projectId, name)
                        const entityId = existing ? existing.id : makeId('ent')
                        if (existing && canUpdateCurrentState(existing.updated_chapter, chapter.number)) {
                            const state = fromJson<Record<string, any>>(existing.current_state_json, {})
                            const stateChanged = !profileOnly && !!afterValue
                            if (stateChanged) state[field] = afterValue
                            const fillProfile = !!profileValue && missingProfile(existing.profile, [AUTO_CREATED_ENTITY_PROFILE])
                            if (stateChanged || fillProfile) {
                                run('UPDATE entities SET profile=?,current_state_json=?,updated_chapter=?,updated_at=? WHERE id=?',
                                    fillProfile ? profileValue : existing.profile, json(state),
                                    stateChanged ? chapter.number : existing.updated_chapter, timestamp, entityId)
                            }
                        } else if (!existing) {
                            const state = !profileOnly && afterValue ? {[field]: afterValue} : {}
                            run('INSERT INTO entities(id,project_id,entity_type,name,profile,current_state_json,status,updated_chapter,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
                                entityId, projectId, change.entity_type || 'item', name, profileValue || AUTO_CREATED_ENTITY_PROFILE, json(state), 'active', chapter.number, timestamp)
                        }
                        if (!profileOnly) {
                            run('INSERT INTO entity_state_history(id,entity_id,chapter_id,chapter_number,field,before_value,after_value,evidence,created_at) VALUES(?,?,?,?,?,?,?,?,?)', makeId('estate'), entityId, chapter.id, chapter.number, field, beforeValue, afterValue, change.evidence || '', timestamp)
                        }
                    }
                    for (const knowledge of payload.knowledge_changes || []) {
                        if (!knowledge || typeof knowledge === 'string') continue
                        const characterName = String(knowledge.character_name || '').trim(),
                            fact = String(knowledge.fact || '').trim()
                        if (!characterName || !fact) continue
                        const character = one('SELECT id FROM characters WHERE project_id=? AND name=?', projectId, characterName)
                        const duplicate = one('SELECT id FROM knowledge_changes WHERE project_id=? AND chapter_id=? AND character_name=? AND fact=?', projectId, chapter.id, characterName, fact)
                        if (!duplicate) run('INSERT INTO knowledge_changes(id,project_id,character_id,character_name,fact,source,certainty,chapter_id,chapter_number,canon_status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)', makeId('know'), projectId, character?.id ?? null, characterName, fact, knowledge.source || '', knowledge.certainty || 'confirmed', chapter.id, chapter.number, 'confirmed', timestamp)
                    }
                    for (const item of payload.foreshadowings || []) {
                        const label = String(item.label || '').trim()
                        if (!label) continue
                        const existing = one('SELECT * FROM foreshadowings WHERE project_id=? AND label=?', projectId, label)
                        const change = item.change
                        const status = ['paid_off', 'recalled', '回收'].includes(change) ? 'paid_off' : ['abandoned', '废弃'].includes(change) ? 'abandoned' : ['revealed', '部分揭示'].includes(change) ? 'revealed' : 'open'
                        if (existing) {
                            if (canUpdateCurrentState(existing.updated_chapter ?? existing.introduced_chapter, chapter.number)) run('UPDATE foreshadowings SET status=?,description=?,updated_chapter=?,updated_at=? WHERE id=?', status, item.description || '', chapter.number, timestamp, existing.id)
                            if (chapter.number < existing.introduced_chapter) run('UPDATE foreshadowings SET introduced_chapter=? WHERE id=?', chapter.number, existing.id)
                        } else {
                            run('INSERT INTO foreshadowings(id,project_id,label,description,introduced_chapter,planned_payoff,status,updated_chapter,updated_at) VALUES(?,?,?,?,?,?,?,?,?)', makeId('foreshadow'), projectId, label, item.description || '', chapter.number, '', status, chapter.number, timestamp)
                        }
                    }
                    const refreshed = chapterById(projectId, chapter.id)
                    updateFts({...refreshed, summary: payload.summary || ''})
                    const storedSnapshot = finishApplySnapshot(projectId, snapshot)
                    run("UPDATE memory_proposals SET status='approved',reviewed_at=?,applied_snapshot_json=? WHERE id=?", timestamp, json(storedSnapshot), proposalId)
                    return {payload, chapterId: chapter.id, chapterNumber: chapter.number, chapterTitle: chapter.title}
                })
                const summaryDir = path.join(safeProjectDir(projectId), 'memory', 'summaries')
                mkdirSync(summaryDir, {recursive: true})
                const summaryDoc = `# 第 ${approved.chapterNumber} 章《${approved.chapterTitle}》摘要\n\n${approved.payload.summary || ''}\n\n## 确认事件\n${(approved.payload.events || []).map((event: any) => `- ${event.description || ''}`).join('\n')}`
                writeFileSync(path.join(summaryDir, `chapter-${String(approved.chapterNumber).padStart(4, '0')}.md`), summaryDoc, 'utf8')
                return {status: 'approved', chapter_id: approved.chapterId, summary: approved.payload.summary || ''}
            }
        }
        if (segments[2] === 'memory' && segments.length === 3 && verb === 'GET') return getMemory(projectId)
        if (segments[2] === 'memory' && segments[3] === 'events' && segments[4] && verb === 'PATCH') return updateMemoryEvent(projectId, segments[4], body)
        if (segments[2] === 'memory' && segments[3] === 'events' && segments[4] && verb === 'DELETE') return deleteMemoryRow(projectId, segments[4], 'events')
        if (segments[2] === 'memory' && segments[3] === 'foreshadowings' && segments[4] && verb === 'PATCH') return updateForeshadowing(projectId, segments[4], body)
        if (segments[2] === 'memory' && segments[3] === 'foreshadowings' && segments[4] && verb === 'DELETE') return deleteMemoryRow(projectId, segments[4], 'foreshadowings')
        if (segments[2] === 'memory' && segments[3] === 'knowledge' && segments[4] && verb === 'PATCH') return updateKnowledge(projectId, segments[4], body)
        if (segments[2] === 'memory' && segments[3] === 'knowledge' && segments[4] && verb === 'DELETE') return deleteMemoryRow(projectId, segments[4], 'knowledge_changes')
        if (segments[2] === 'world-settings' && segments.length === 3 && verb === 'GET') {
            projectById(projectId)
            return listWorldSettings(projectId)
        }
        if (segments[2] === 'world-settings' && segments[3] === 'batch' && segments.length === 4 && verb === 'POST') return batchCreateWorldSettings(projectId, body)
        if (segments[2] === 'world-settings' && segments[3] === 'import' && segments.length === 4 && verb === 'POST') return importWorldSettings(projectId, body)
        if (segments[2] === 'world-settings' && segments.length === 3 && verb === 'POST') return createWorldSetting(projectId, body)
        if (segments[2] === 'world-settings' && segments[3] && segments.length === 4 && verb === 'PATCH') return updateWorldSetting(projectId, segments[3], body)
        if (segments[2] === 'world-settings' && segments[3] && segments.length === 4 && verb === 'DELETE') return deleteWorldSetting(projectId, segments[3])
        if (segments[2] === 'settings' && segments[3] === 'generate' && verb === 'POST') {
            const project = projectById(projectId)
            const idea = requireString(body.idea).trim()
            if (!idea) fail('请先输入故事想法或灵感。', 400)
            if (idea.length > 4000) fail('故事想法不能超过 4000 个字符。', 400)
            const instruction = requireString(body.instruction).trim()
            if (instruction.length > 2000) fail('补充要求不能超过 2000 个字符。', 400)
            const isDemo = Boolean(project.is_demo) || !LLM_ENABLED
            if (isDemo) return {settings: demoSettings(project, idea), is_demo: true}
            const current = currentSettingsContext(project)
            const raw = await llmGenerate(
                SYSTEM_ARCHITECT,
                settingsPrompt(current, Number(project.target_words || 0), idea, instruction),
                {temperature: 0.8, maxTokens: 12000},
            )
            const parsed = parseModelJson<any>(raw, '项目设定')
            const str = (value: unknown) => typeof value === 'string' ? value.trim() : ''
            const settings = {
                title: str(parsed.title) || project.title,
                genre: str(parsed.genre) || project.genre,
                platform: str(parsed.platform) || project.platform,
                premise: str(parsed.premise),
                world_bible: str(parsed.world_bible),
                story_outline: str(parsed.story_outline),
                style_guide: str(parsed.style_guide),
            }
            if (!settings.premise || !settings.world_bible || !settings.story_outline || !settings.style_guide) {
                fail('模型返回的项目设定不完整，请重试。', 502)
            }
            return {settings, is_demo: false}
        }
        if (segments[2] === 'characters' && segments[3] === 'generate' && verb === 'POST') {
            const project = projectById(projectId)
            const hasQuery = body.query !== undefined
            const query = requireString(hasQuery ? body.query : body.instruction).trim()
            const instruction = hasQuery ? requireString(body.instruction).trim() : ''
            if (query.length > 2000) fail('人物需求不能超过 2000 个字符。', 400)
            if (instruction.length > 2000) fail('补充要求不能超过 2000 个字符。', 400)
            const searchQuery = query || instruction
            const hits = searchQuery ? searchProject(projectId, searchQuery, {mode: 'manual', limit: 8}) : []
            const isDemo = Boolean(project.is_demo) || !LLM_ENABLED
            const existingNames = new Set(
                all('SELECT name FROM characters WHERE project_id=?', projectId).map(row => String(row.name || '').trim()),
            )
            const conflictsOf = (characters: GeneratedCharacter[]) =>
                characters.map(item => item.name).filter(name => existingNames.has(name))
            if (isDemo) {
                const characters = demoGeneratedCharacters(query)
                return {characters, search_matches: hits, conflicts: conflictsOf(characters), is_demo: true}
            }
            const context = characterGenerationContext(project, searchQuery, hits)
            const raw = await llmGenerate(SYSTEM_CHARACTER, characterPrompt(context, query, instruction), {temperature: 0.85, maxTokens: 8000})
            const characters = parseGeneratedCharacters(raw)
            return {characters, search_matches: hits, conflicts: conflictsOf(characters), is_demo: false}
        }
        if (segments[2] === 'characters' && segments[3] === 'batch' && segments.length === 4 && verb === 'POST') {
            projectById(projectId)
            const items: any[] = Array.isArray(body.characters) ? body.characters : []
            if (!items.length) fail('没有可保存的人物。', 400)
            if (items.length > 10) fail('一次最多保存 10 位人物。', 400)
            const seenNames = new Set<string>()
            const prepared = items.map((item: any) => {
                const source = item && typeof item === 'object' ? item : {}
                const name = requireString(source.name).trim()
                if (!name || name.length > 100) fail('人物名称必填，且不能超过 100 个字符。', 400)
                if (seenNames.has(name)) fail(`人物名称「${name}」重复，请修改后再保存。`, 400)
                seenNames.add(name)
                const rawStatus = requireString(source.status).trim().toLowerCase()
                const status = rawStatus === 'dead' ? 'dead' : rawStatus === 'unknown' ? 'unknown' : 'alive'
                const aliases = Array.isArray(source.aliases)
                    ? source.aliases.map((alias: unknown) => requireString(alias).trim()).filter(Boolean).slice(0, 10)
                    : []
                const currentState: Record<string, string> = {}
                if (source.current_state && typeof source.current_state === 'object' && !Array.isArray(source.current_state)) {
                    for (const [rawKey, rawValue] of Object.entries(source.current_state as Record<string, unknown>)) {
                        const key = String(rawKey).trim().slice(0, 60)
                        const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue == null ? '' : String(rawValue).trim()
                        if (key && value) currentState[key] = value.slice(0, 400)
                    }
                }
                return {
                    name,
                    role: requireString(source.role).trim().slice(0, 60),
                    profile: requireString(source.profile).trim().slice(0, 20000),
                    status,
                    aliases,
                    current_state: currentState,
                }
            })
            const timestamp = now()
            return transaction(() => prepared.map(item => {
                const id = makeId('char')
                run('INSERT INTO characters(id,project_id,name,aliases_json,role,profile,current_state_json,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
                    id, projectId, item.name, json(item.aliases), item.role, item.profile, json(item.current_state), item.status, timestamp)
                return {
                    ...one('SELECT * FROM characters WHERE id=?', id),
                    aliases: item.aliases,
                    current_state: item.current_state,
                }
            }))
        }
        if (segments[2] === 'characters' && segments.length === 3 && verb === 'POST') return createCharacter(projectId, body)
        if (segments[2] === 'characters' && segments[3] && segments.length === 4 && verb === 'PATCH') return updateCharacter(projectId, segments[3], body, 'character')
        if (segments[2] === 'characters' && segments[3] && segments.length === 4 && verb === 'DELETE') return deleteCharacterOrEntity(projectId, segments[3], 'character')
        if (segments[2] === 'entities' && segments.length === 3 && verb === 'POST') return createEntity(projectId, body)
        if (segments[2] === 'entities' && segments[3] && segments.length === 4 && verb === 'PATCH') return updateCharacter(projectId, segments[3], body, 'entity')
        if (segments[2] === 'entities' && segments[3] && segments.length === 4 && verb === 'DELETE') return deleteCharacterOrEntity(projectId, segments[3], 'entity')
        if (segments[2] === 'search' && verb === 'POST') {
            projectById(projectId)
            const query = requireString(body.query).trim()
            if (query.length < 2 || !analyzeQuery(projectId, query).units.length) fail('请输入至少两个字符的检索词', 400)
            const limit = Math.max(1, Math.min(30, Number(body.limit || 10)))
            return searchProject(projectId, query, {mode: 'manual', limit})
        }
    }
    fail(`未找到 API：${verb} /api/${route}`, 404)
}

function getWorldSettingRow(projectId: string, id: string) {
    const row = one('SELECT * FROM world_settings WHERE id=? AND project_id=?', id, projectId)
    if (!row) fail('设定条目不存在', 404)
    return row
}

function worldSettingDescendantIds(projectId: string, id: string): string[] {
    return all(`WITH RECURSIVE tree(id) AS (
        SELECT id FROM world_settings WHERE id=? AND project_id=?
        UNION ALL
        SELECT w.id FROM world_settings w JOIN tree t ON w.parent_id = t.id WHERE w.project_id=?
    ) SELECT id FROM tree`, id, projectId, projectId).map(row => String(row.id))
}

function validateWorldParent(projectId: string, category: WorldSettingCategory, parentId: string | null, selfId?: string) {
    if (!parentId) return
    if (selfId && parentId === selfId) fail('上级节点不能是自己', 400)
    const parent = one('SELECT * FROM world_settings WHERE id=? AND project_id=?', parentId, projectId)
    if (!parent) fail('上级节点不存在', 404)
    if (parent.category !== category) fail('上级节点必须属于同一分类', 400)
    if (selfId && worldSettingDescendantIds(projectId, selfId).includes(parentId)) {
        fail('不能把节点移动到自己的下级节点', 400)
    }
}

function nextWorldSortOrder(projectId: string, category: WorldSettingCategory, parentId: string | null): number {
    const rows = all('SELECT sort_order FROM world_settings WHERE project_id=? AND category=? AND parent_id IS ?', projectId, category, parentId)
    return rows.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), -1) + 1
}

function normalizeWorldSettingInput(projectId: string, body: any, existing?: SqlRow) {
    const source = body && typeof body === 'object' ? body : {}
    if (source.category !== undefined && !isWorldSettingCategory(source.category)) fail('无效的设定分类', 400)
    const category: WorldSettingCategory = isWorldSettingCategory(source.category)
        ? source.category
        : (existing?.category as WorldSettingCategory) || 'rules'
    const title = source.title !== undefined ? requireString(source.title).trim() : requireString(existing?.title, '').trim()
    if (!title || title.length > 200) fail('设定名称必填，且不能超过 200 个字符。', 400)
    let content = existing ? requireString(existing.content, '') : ''
    if (source.content !== undefined) {
        if (typeof source.content !== 'string') fail('设定内容必须为文本', 400)
        content = source.content.trim()
        if (content.length > 50000) fail('设定内容不能超过 50000 个字符', 400)
    }
    let parentId: string | null
    if (source.parent_id !== undefined) {
        parentId = source.parent_id == null || source.parent_id === '' ? null : requireString(source.parent_id).trim() || null
    } else {
        parentId = existing ? (existing.parent_id ?? null) : null
        if (existing && existing.category !== category) parentId = null
    }
    validateWorldParent(projectId, category, parentId, existing?.id)
    return {category, title, content, parent_id: parentId}
}

function createWorldSetting(projectId: string, body: any) {
    projectById(projectId)
    const data = normalizeWorldSettingInput(projectId, body)
    const id = makeId('ws')
    const timestamp = now()
    const sortOrder = nextWorldSortOrder(projectId, data.category, data.parent_id)
    run('INSERT INTO world_settings(id,project_id,category,parent_id,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id, projectId, data.category, data.parent_id, data.title, data.content, sortOrder, timestamp, timestamp)
    saveProjectFiles(projectById(projectId))
    return getWorldSettingRow(projectId, id)
}

function batchCreateWorldSettings(projectId: string, body: any) {
    projectById(projectId)
    const items: any[] = Array.isArray(body.items) ? body.items : []
    if (!items.length) fail('没有可保存的设定条目。', 400)
    if (items.length > 100) fail('一次最多保存 100 条设定。', 400)
    const prepared = items.map(item => {
        const source = item && typeof item === 'object' ? item : {}
        return normalizeWorldSettingInput(projectId, {
            category: source.category ?? 'rules',
            parent_id: source.parent_id ?? null,
            title: source.title,
            content: source.content ?? '',
        })
    })
    const created = transaction(() => prepared.map(data => {
        const id = makeId('ws')
        const timestamp = now()
        const sortOrder = nextWorldSortOrder(projectId, data.category, data.parent_id)
        run('INSERT INTO world_settings(id,project_id,category,parent_id,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
            id, projectId, data.category, data.parent_id, data.title, data.content, sortOrder, timestamp, timestamp)
        return getWorldSettingRow(projectId, id)
    }))
    saveProjectFiles(projectById(projectId))
    return created
}

function updateWorldSetting(projectId: string, settingId: string, body: any) {
    projectById(projectId)
    const existing = getWorldSettingRow(projectId, settingId)
    const data = normalizeWorldSettingInput(projectId, body, existing)
    const timestamp = now()
    run('UPDATE world_settings SET category=?, parent_id=?, title=?, content=?, updated_at=? WHERE id=? AND project_id=?',
        data.category, data.parent_id, data.title, data.content, timestamp, settingId, projectId)
    if (data.category !== existing.category) {
        const descendants = worldSettingDescendantIds(projectId, settingId).filter(id => id !== settingId)
        for (const descendantId of descendants) {
            run('UPDATE world_settings SET category=?, updated_at=? WHERE id=? AND project_id=?', data.category, timestamp, descendantId, projectId)
        }
    }
    saveProjectFiles(projectById(projectId))
    return getWorldSettingRow(projectId, settingId)
}

function deleteWorldSetting(projectId: string, settingId: string) {
    projectById(projectId)
    getWorldSettingRow(projectId, settingId)
    const removed = worldSettingDescendantIds(projectId, settingId).length
    run('DELETE FROM world_settings WHERE id=? AND project_id=?', settingId, projectId)
    saveProjectFiles(projectById(projectId))
    return {deleted: true, id: settingId, removed}
}

function importWorldSettings(projectId: string, body: any) {
    projectById(projectId)
    const sections: any[] = Array.isArray(body.sections) ? body.sections : []
    if (!sections.length) fail('没有可导入的设定。', 400)
    const prepared = sections.map(section => {
        const source = section && typeof section === 'object' ? section : {}
        if (!isWorldSettingCategory(source.category)) fail('无效的设定分类', 400)
        const markdown = requireString(source.markdown)
        if (markdown.length > 60000) fail('设定内容过长', 400)
        return {category: source.category as WorldSettingCategory, markdown}
    })
    transaction(() => {
        for (const section of prepared) replaceWorldSettingCategory(projectId, section.category, section.markdown)
    })
    saveProjectFiles(projectById(projectId))
    return {world_settings: listWorldSettings(projectId)}
}

function getMemory(projectId: string) {
    projectById(projectId)
    const characters = all('SELECT * FROM characters WHERE project_id=? ORDER BY name', projectId).map(row => ({
        ...row, aliases: fromJson(row.aliases_json, []), current_state: fromJson(row.current_state_json, {}),
        history: all('SELECT chapter_number,field,before_value,after_value,evidence FROM character_state_history WHERE character_id=? ORDER BY chapter_number', row.id),
    }))
    const entities = all('SELECT * FROM entities WHERE project_id=? ORDER BY entity_type,name', projectId).map(row => ({
        ...row, aliases: fromJson(row.aliases_json, []), current_state: fromJson(row.current_state_json, {}),
        history: all('SELECT chapter_number,field,before_value,after_value,evidence FROM entity_state_history WHERE entity_id=? ORDER BY chapter_number', row.id),
    }))
    const world_settings = listWorldSettings(projectId)
    const events = all('SELECT * FROM events WHERE project_id=? ORDER BY chapter_number DESC LIMIT 100', projectId)
    const knowledge = all('SELECT * FROM knowledge_changes WHERE project_id=? ORDER BY chapter_number DESC LIMIT 200', projectId)
    const foreshadowings = all('SELECT * FROM foreshadowings WHERE project_id=? ORDER BY introduced_chapter', projectId)
    const summaries = all("SELECT id,number,title,summary,status,updated_at FROM chapters WHERE project_id=? AND summary<>'' ORDER BY number DESC LIMIT 30", projectId).reverse()
    const pending = one("SELECT COUNT(*) AS n FROM memory_proposals WHERE project_id=? AND status='pending'", projectId)?.n || 0
    return {
        characters,
        entities,
        world_settings,
        events,
        knowledge_changes: knowledge,
        foreshadowings,
        summaries,
        pending_proposals: pending
    }
}

function updateMemoryEvent(projectId: string, id: string, body: any) {
    projectById(projectId)
    const row = one('SELECT * FROM events WHERE id=? AND project_id=?', id, projectId)
    if (!row) fail('事件不存在', 404)
    run('UPDATE events SET description=?,story_time=?,event_type=? WHERE id=? AND project_id=?',
        body.description != null ? requireString(body.description) : row.description,
        body.story_time != null ? requireString(body.story_time) : row.story_time,
        body.event_type != null ? requireString(body.event_type) : row.event_type,
        id, projectId)
    return one('SELECT * FROM events WHERE id=? AND project_id=?', id, projectId)
}

function updateForeshadowing(projectId: string, id: string, body: any) {
    projectById(projectId)
    const row = one('SELECT * FROM foreshadowings WHERE id=? AND project_id=?', id, projectId)
    if (!row) fail('伏笔不存在', 404)
    run('UPDATE foreshadowings SET label=?,description=?,status=?,planned_payoff=? WHERE id=? AND project_id=?',
        body.label != null ? requireString(body.label) : row.label,
        body.description != null ? requireString(body.description) : row.description,
        body.status != null ? requireString(body.status) : row.status,
        body.planned_payoff != null ? requireString(body.planned_payoff) : row.planned_payoff,
        id, projectId)
    return one('SELECT * FROM foreshadowings WHERE id=? AND project_id=?', id, projectId)
}

function updateKnowledge(projectId: string, id: string, body: any) {
    projectById(projectId)
    const row = one('SELECT * FROM knowledge_changes WHERE id=? AND project_id=?', id, projectId)
    if (!row) fail('人物知识记录不存在', 404)
    run('UPDATE knowledge_changes SET character_name=?,fact=?,source=?,certainty=? WHERE id=? AND project_id=?',
        body.character_name != null ? requireString(body.character_name) : row.character_name,
        body.fact != null ? requireString(body.fact) : row.fact,
        body.source != null ? requireString(body.source) : row.source,
        body.certainty != null ? requireString(body.certainty) : row.certainty,
        id, projectId)
    return one('SELECT * FROM knowledge_changes WHERE id=? AND project_id=?', id, projectId)
}

function deleteMemoryRow(projectId: string, id: string, table: 'events' | 'foreshadowings' | 'knowledge_changes') {
    projectById(projectId)
    const row = one(`SELECT 1
                     FROM ${table}
                     WHERE id = ?
                       AND project_id = ?`, id, projectId)
    if (!row) fail('记录不存在', 404)
    run(`DELETE
         FROM ${table}
         WHERE id = ?
           AND project_id = ?`, id, projectId)
    return {deleted: true, id}
}

function createCharacter(projectId: string, body: any) {
    const name = requireString(body.name).trim()
    if (!name || name.length > 100) fail('人物名称必填，且不能超过 100 个字符。')
    projectById(projectId)
    const id = makeId('char')
    run('INSERT INTO characters(id,project_id,name,aliases_json,role,profile,current_state_json,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id, projectId, name, json(body.aliases || []), body.role || '', body.profile || '', json(body.current_state || {}), body.status || 'alive', now())
    return {
        ...one('SELECT * FROM characters WHERE id=?', id),
        aliases: body.aliases || [],
        current_state: body.current_state || {}
    }
}

function createEntity(projectId: string, body: any) {
    const name = requireString(body.name).trim()
    if (!name || name.length > 120) fail('实体名称必填，且不能超过 120 个字符。')
    projectById(projectId)
    const id = makeId('ent')
    run('INSERT INTO entities(id,project_id,entity_type,name,aliases_json,profile,current_state_json,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id, projectId, body.entity_type || 'item', name, json(body.aliases || []), body.profile || '', json(body.current_state || {}), body.status || 'active', now())
    return {
        ...one('SELECT * FROM entities WHERE id=?', id),
        aliases: body.aliases || [],
        current_state: body.current_state || {}
    }
}

function deleteCharacterOrEntity(projectId: string, id: string, kind: 'character' | 'entity') {
    const table = kind === 'character' ? 'characters' : 'entities'
    projectById(projectId)
    const existing = one(`SELECT id, name
                          FROM ${table}
                          WHERE id = ?
                            AND project_id = ?`, id, projectId)
    if (!existing) fail(kind === 'character' ? '人物不存在' : '实体不存在', 404)
    transaction(() => {
        // 事件保留故事事实；人物被删除后把 subject_id 回写为姓名，避免悬空 ID。
        if (kind === 'character') {
            run('UPDATE events SET subject_id=? WHERE project_id=? AND subject_id=?', existing.name, projectId, id)
        }
        // 状态变化历史通过外键级联删除；knowledge_changes.character_id 置空但保留认知记录。
        run(`DELETE FROM ${table} WHERE id=? AND project_id=?`, id, projectId)
    })
    return {deleted: true, id}
}

function updateCharacter(projectId: string, entityId: string, body: any, kind: 'character' | 'entity') {
    const table = kind === 'character' ? 'characters' : 'entities'
    const historyTable = kind === 'character' ? 'character_state_history' : 'entity_state_history'
    const fk = kind === 'character' ? 'character_id' : 'entity_id'
    const existing = one(`SELECT *
                          FROM ${table}
                          WHERE id = ?
                            AND project_id = ?`, entityId, projectId)
    if (!existing) fail(kind === 'character' ? '人物不存在' : '实体不存在', 404)
    const effectiveChapter = Number(body.effective_chapter || 0)
    const chapterId = effectiveChapter ? one('SELECT id FROM chapters WHERE project_id=? AND number=?', projectId, effectiveChapter)?.id ?? null : null
    const updates: Record<string, any> = {}
    for (const key of ['name', 'role', 'profile', 'status']) if (body[key] != null && (key !== 'role' || kind === 'character')) updates[key] = body[key]
    if (body.aliases != null) updates.aliases_json = json(body.aliases)
    if (body.current_state != null) updates.current_state_json = json(body.current_state)
    if (updates.status != null && updates.status !== existing.status) {
        run(`INSERT INTO ${historyTable}(id, ${fk}, chapter_id, chapter_number, field, before_value, after_value,
                                         evidence, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            makeId(kind === 'character' ? 'cstate' : 'estate'), entityId, chapterId, effectiveChapter, 'status', existing.status, updates.status, '作者手动更新', now())
    }
    if (body.current_state != null) {
        const oldState = fromJson<Record<string, any>>(existing.current_state_json, {})
        for (const [field, after] of Object.entries(body.current_state as Record<string, any>)) {
            if (oldState[field] !== after) run(`INSERT INTO ${historyTable}(id, ${fk}, chapter_id, chapter_number,
                                                                            field, before_value, after_value, evidence,
                                                                            created_at)
                                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                makeId(kind === 'character' ? 'cstate' : 'estate'), entityId, chapterId, effectiveChapter, field, serializedStateValue(oldState[field]), serializedStateValue(after), '作者手动更新', now())
        }
    }
    updates.updated_at = now()
    const fields = Object.keys(updates)
    run(`UPDATE ${table}
         SET ${fields.map(field => `${field}=?`).join(',')}
         WHERE id = ?`, ...fields.map(field => updates[field]), entityId)
    const result = one(`SELECT *
                        FROM ${table}
                        WHERE id = ?`, entityId)!
    return {
        ...result,
        aliases: fromJson(result.aliases_json, []),
        current_state: fromJson(result.current_state_json, {})
    }
}

const DIRECT_GENERATION_SYSTEM = '你是严格遵循用户指令的中文写作与编辑助手。请只输出用户要求的最终结果，不要复述提示词，不要添加任务外的解释或说明。'

/** 直接调用已配置模型生成：把拼接台组装的完整提示词作为用户消息，SSE 流式返回结果。 */
export async function createPromptStream(projectId: string, body: any, signal?: AbortSignal): Promise<Response> {
    const project = projectById(projectId)
    const prompt = requireString(body.prompt).trim()
    if (!prompt) fail('提示词为空，请先选择模板、素材或填写输入', 400)
    if (prompt.length > 300000) fail('提示词过长（超过 30 万字符），请精简素材后再生成', 400)
    const system = requireString(body.system).trim() || DIRECT_GENERATION_SYSTEM
    const isDemo = Boolean(project.is_demo) || !LLM_ENABLED
    const encoder = new TextEncoder()
    const event = (name: string, payload: unknown) => encoder.encode(`event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`)
    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            try {
                let model = 'demo'
                if (isDemo) {
                    const message = '（演示模式）未发起真实模型调用：当前是演示项目或服务端未配置模型 API。请先在 .env 配置 LLM_BASE_URL、LLM_API_KEY、LLM_MODEL 后重试，或复制提示词到网页 AI 生成后粘贴回填。'
                    for (let index = 0; index < message.length; index += 30) controller.enqueue(event('delta', {text: message.slice(index, index + 30)}))
                } else {
                    model = LLM_MODEL
                    for await (const text of await streamModelText(system, prompt, LLM_MAX_OUTPUT_TOKENS, signal)) {
                        if (signal?.aborted) break
                        controller.enqueue(event('delta', {text}))
                    }
                }
                controller.enqueue(event('done', {is_demo: isDemo, model}))
            } catch (error) {
                if (!signal?.aborted) controller.enqueue(event('error', {message: error instanceof Error ? error.message : '模型生成失败'}))
            } finally {
                try {
                    controller.close()
                } catch { /* client may have stopped the stream */
                }
            }
        },
    })
    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no'
        }
    })
}

export async function createDraftStream(projectId: string, chapterId: string, body: any, signal?: AbortSignal): Promise<Response> {
    const project = projectById(projectId)
    const chapter = chapterById(projectId, chapterId)
    if (!String(chapter.outline || '').trim()) fail('请先填写或生成章节纲要', 400)
    const isDemo = Boolean(project.is_demo) || !LLM_ENABLED
    const context = isDemo ? '' : buildContext(projectId, chapterId, chapterIntentQuery(chapter), {methodology: true, outline: false})
    const targetWords = Math.max(300, Math.min(10000, Number(body.target_words || 2500)))
    const prompt = draftPrompt(context, chapter, requireString(body.instruction), targetWords)
    const encoder = new TextEncoder()
    const event = (name: string, payload: unknown) => encoder.encode(`event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`)
    const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
            try {
                let model = 'demo'
                if (isDemo) {
                    const draft = demoDraft(chapter)
                    for (let index = 0; index < draft.length; index += 40) controller.enqueue(event('delta', {text: draft.slice(index, index + 40)}))
                } else {
                    model = LLM_MODEL
                    for await (const text of await streamModelText(SYSTEM_AUTHOR, prompt, targetWords * 2, signal)) {
                        if (signal?.aborted) break
                        controller.enqueue(event('delta', {text}))
                    }
                }
                controller.enqueue(event('done', {source_revision: chapter.updated_at, is_demo: isDemo, model}))
            } catch (error) {
                if (!signal?.aborted) controller.enqueue(event('error', {message: error instanceof Error ? error.message : '正文生成失败'}))
            } finally {
                try {
                    controller.close()
                } catch { /* client may have stopped the stream */
                }
            }
        },
    })
    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no'
        }
    })
}
