import {all} from './db'
import type {SearchResult, SearchResultKind} from '../types'

export type SearchMode = 'manual' | 'context'

export type SearchOptions = {
    mode?: SearchMode
    beforeNumber?: number
    limit?: number
    exclude?: {
        chapterIds?: Set<string>
        chapterNumbers?: Set<number>
        eventIds?: Set<string>
        knowledgeIds?: Set<string>
        foreshadowingIds?: Set<string>
    }
}

type UnitKind = 'entity' | 'phrase' | 'ascii' | 'loose'

export type QueryUnit = {
    text: string
    norm: string
    kind: UnitKind
    weight: number
    viaLike: boolean
    bigrams: string[]
    trigrams: string[]
}

export type AnalyzedQuery = {raw: string; units: QueryUnit[]}

const MAX_QUERY_LENGTH = 2000
const MULTI_STOP = ['为什么', '什么', '怎么', '如何', '是否', '以及', '关于', '有关', '之后', '之前', '然后', '但是', '因为', '所以', '如果', '这个', '那个', '一个']
const SINGLE_STOP = ['的', '地', '得', '了', '着', '过', '和', '与', '及', '或', '把', '被', '在', '是', '就', '也', '都', '又', '还', '很', '更', '最', '吗', '呢', '吧', '啊', '么', '这', '那', '哪', '谁']
const STOP_RE = new RegExp([...MULTI_STOP, ...SINGLE_STOP].sort((a, b) => b.length - a.length).join('|'), 'g')

const foldForMatch = (value: string) => value.normalize('NFKC').replace(/[A-Z]/g, ch => ch.toLowerCase())
const isPureCjk = (value: string) => /^[㐀-鿿]+$/.test(value)
const isAsciiWord = (value: string) => /^[a-z0-9_]+$/.test(value)

function parseAliases(value: unknown): string[] {
    try {
        const parsed = typeof value === 'string' ? JSON.parse(value) : value
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    } catch {
        return []
    }
}

function distinctWindows(value: string, size: number): string[] {
    const out: string[] = []
    const seen = new Set<string>()
    for (let i = 0; i + size <= value.length; i++) {
        const piece = value.slice(i, i + size)
        if (seen.has(piece)) continue
        seen.add(piece)
        out.push(piece)
    }
    return out
}

function makeUnit(text: string, kind: UnitKind, weight: number): QueryUnit {
    const norm = foldForMatch(text)
    const simple = isPureCjk(norm) || isAsciiWord(norm)
    return {
        text: norm,
        norm,
        kind,
        weight,
        viaLike: norm.length < 3 || !simple,
        bigrams: [],
        trigrams: [],
    }
}

function loadEntityDictionary(projectId: string) {
    const map = new Map<string, {norm: string; surface: string; canonical: string}>()
    const add = (surface: string, canonical: string) => {
        const clean = surface.trim()
        const norm = foldForMatch(clean)
        if (norm.length < 2 || map.has(norm)) return
        map.set(norm, {norm, surface: clean, canonical: canonical.trim() || clean})
    }
    for (const row of all('SELECT name, aliases_json FROM characters WHERE project_id=?', projectId)) {
        const name = String(row.name || '').trim()
        add(name, name)
        for (const alias of parseAliases(row.aliases_json)) add(alias, name)
    }
    for (const row of all('SELECT name, aliases_json FROM entities WHERE project_id=?', projectId)) {
        const name = String(row.name || '').trim()
        add(name, name)
        for (const alias of parseAliases(row.aliases_json)) add(alias, name)
    }
    for (const row of all('SELECT label FROM foreshadowings WHERE project_id=?', projectId)) {
        const label = String(row.label || '').trim()
        add(label, label)
    }
    const entries = [...map.values()].sort((a, b) => b.norm.length - a.norm.length)
    const byFirst = new Map<string, typeof entries>()
    for (const entry of entries) {
        const first = entry.norm[0]
        const list = byFirst.get(first) || []
        list.push(entry)
        byFirst.set(first, list)
    }
    return byFirst
}

function extractQuoted(raw: string): {quoted: string[]; rest: string} {
    const quoted: string[] = []
    const rest = raw.replace(/"([^"]{2,})"|“([^”]{2,})”|「([^」]{2,})」/g, (_match, a, b, c) => {
        const value = String(a ?? b ?? c ?? '').trim()
        if (value) quoted.push(value)
        return ' '
    })
    return {quoted, rest}
}

export function analyzeQuery(projectId: string, rawQuery: string): AnalyzedQuery {
    const raw = String(rawQuery || '').trim().slice(0, MAX_QUERY_LENGTH)
    const folded = foldForMatch(raw)
    if (!folded) return {raw, units: []}

    const {quoted, rest} = extractQuoted(folded)
    const dictionary = loadEntityDictionary(projectId)
    const matches: Array<{start: number; end: number; surface: string; canonical: string}> = []
    let cursor = 0
    while (cursor < rest.length) {
        const candidates = dictionary.get(rest[cursor])
        let found: {norm: string; surface: string; canonical: string} | undefined
        if (candidates) {
            for (const candidate of candidates) {
                if (rest.startsWith(candidate.norm, cursor)) {
                    found = candidate
                    break
                }
            }
        }
        if (found) {
            matches.push({start: cursor, end: cursor + found.norm.length, surface: found.surface, canonical: found.canonical})
            cursor += found.norm.length
        } else {
            cursor++
        }
    }

    const leftoverChars = rest.split('')
    for (const match of matches) {
        for (let i = match.start; i < match.end; i++) leftoverChars[i] = ' '
    }
    const leftover = leftoverChars.join('')

    const units: QueryUnit[] = []
    const seen = new Set<string>()
    const addUnit = (unit: QueryUnit | null) => {
        if (!unit || !unit.norm || seen.has(unit.norm)) return
        seen.add(unit.norm)
        units.push(unit)
    }

    let entityCount = 0
    for (const match of matches) {
        if (entityCount >= 4) break
        const surfaces = [match.surface, match.canonical].filter((item, index, list) => item && list.indexOf(item) === index)
        for (const surface of surfaces) {
            if (entityCount >= 4) break
            const norm = foldForMatch(surface)
            if (!norm || seen.has(norm)) continue
            seen.add(norm)
            units.push({...makeUnit(surface, 'entity', 2.5)})
            entityCount++
        }
    }

    for (const phrase of quoted) {
        const norm = foldForMatch(phrase)
        if (norm.length < 2) continue
        addUnit(makeUnit(phrase, 'phrase', 2.0))
    }

    const chunks = leftover.split(/[\s\p{P}\p{S}]+/u).filter(Boolean)
    const tokens: string[] = []
    for (const chunk of chunks) {
        const norm = foldForMatch(chunk)
        if (!norm) continue
        if (isPureCjk(norm) && norm.length <= 3) {
            // Keep short words intact (e.g. 现在/过去), only drop chunks made solely of stop words.
            if (norm.replace(STOP_RE, '').length > 0) tokens.push(norm)
        } else {
            tokens.push(...norm.replace(STOP_RE, ' ').split(/[\s\p{P}\p{S}]+/u).filter(Boolean))
        }
    }
    let phraseCount = 0
    let looseCount = 0
    for (const token of tokens) {
        const norm = foldForMatch(token)
        if (norm.length < 2) continue
        if (isPureCjk(norm)) {
            if (norm.length <= 3) {
                if (phraseCount >= 8) continue
                const unit = makeUnit(norm, 'phrase', 2.0)
                if (seen.has(unit.norm)) continue
                seen.add(unit.norm)
                units.push(unit)
                phraseCount++
            } else {
                if (looseCount >= 2) continue
                const unit = makeUnit(norm, 'loose', 1.0)
                unit.bigrams = distinctWindows(norm, 2)
                unit.trigrams = distinctWindows(norm, 3).slice(0, 32)
                if (seen.has(unit.norm)) continue
                seen.add(unit.norm)
                units.push(unit)
                looseCount++
            }
        } else if (isAsciiWord(norm)) {
            if (phraseCount >= 8) continue
            const unit = makeUnit(norm, 'ascii', 1.5)
            if (seen.has(unit.norm)) continue
            seen.add(unit.norm)
            units.push(unit)
            phraseCount++
        } else {
            if (phraseCount >= 8) continue
            const unit = makeUnit(norm, 'phrase', 2.0)
            if (seen.has(unit.norm)) continue
            seen.add(unit.norm)
            units.push(unit)
            phraseCount++
        }
    }

    // Cap the total trigram budget for loose segments so a long outline produces a compact FTS query.
    let trigramBudget = 32
    for (const unit of units) {
        if (unit.kind !== 'loose') continue
        if (unit.trigrams.length > trigramBudget) unit.trigrams = unit.trigrams.slice(0, trigramBudget)
        trigramBudget -= unit.trigrams.length
    }

    return {raw, units}
}

type EvalResult = {
    score: number
    matchedStrongTexts: string[]
    matchedBigrams: string[]
    looseTotal: number
    fieldNeedles: Record<string, string[]>
}

function evaluateRow(units: QueryUnit[], fields: Record<string, string>, weights: Record<string, number>, primaryField: string): EvalResult {
    const folded: Record<string, string> = {}
    for (const [key, value] of Object.entries(fields)) folded[key] = foldForMatch(String(value || ''))
    const fieldNeedles: Record<string, string[]> = {}
    const matchedStrongTexts: string[] = []
    const matchedBigrams = new Set<string>()
    const strongTotal = units.filter(unit => unit.kind !== 'loose').length
    const looseBigramsTotal = new Set<string>()
    for (const unit of units) if (unit.kind === 'loose') for (const bg of unit.bigrams) looseBigramsTotal.add(bg)
    let score = 0
    let primaryMatched = false

    for (const unit of units) {
        if (unit.kind === 'loose') {
            if (!unit.bigrams.length) continue
            let best = 0
            for (const [field, text] of Object.entries(folded)) {
                if (!text) continue
                const direct = unit.norm.length > 0 && text.includes(unit.norm)
                const hits = direct ? unit.bigrams : unit.bigrams.filter(bg => text.includes(bg))
                if (!hits.length && !direct) continue
                const ratio = direct ? 1 : hits.length / unit.bigrams.length
                const value = (weights[field] || 0) * ratio
                if (value > best) best = value
                const needles = fieldNeedles[field] || (fieldNeedles[field] = [])
                if (direct) needles.push(unit.text)
                else needles.push(...hits)
                for (const bg of hits) matchedBigrams.add(bg)
            }
            if (best > 0) score += unit.weight * best
        } else {
            let best = 0
            let matched = false
            for (const [field, text] of Object.entries(folded)) {
                if (!text || !text.includes(unit.norm)) continue
                matched = true
                const value = weights[field] || 0
                if (value > best) best = value
                const needles = fieldNeedles[field] || (fieldNeedles[field] = [])
                needles.push(unit.text)
                if (field === primaryField) primaryMatched = true
            }
            if (matched) {
                score += unit.weight * best
                matchedStrongTexts.push(unit.text)
            }
        }
    }

    if (strongTotal > 0) score += 0.75 * matchedStrongTexts.length / strongTotal
    if (looseBigramsTotal.size > 0) score += 0.75 * matchedBigrams.size / looseBigramsTotal.size
    if (primaryMatched) score += 0.5

    return {
        score,
        matchedStrongTexts,
        matchedBigrams: [...matchedBigrams],
        looseTotal: looseBigramsTotal.size,
        fieldNeedles,
    }
}

function passesContextGuard(ev: EvalResult): boolean {
    if (ev.matchedStrongTexts.length > 0) return true
    return ev.looseTotal > 0 && ev.matchedBigrams.length >= 2 && ev.matchedBigrams.length / ev.looseTotal >= 0.5
}

function makeSnippet(text: string, needles: string[], maxLen = 120): string {
    const clean = String(text || '').normalize('NFKC').replace(/\s+/g, ' ').trim()
    if (!clean) return ''
    if (clean.length <= maxLen) return clean
    const folded = foldForMatch(clean)
    let index = -1
    let needleLength = 0
    for (const needle of needles) {
        const candidate = String(needle || '').trim()
        if (!candidate) continue
        const pos = folded.indexOf(foldForMatch(candidate))
        if (pos >= 0 && (index < 0 || pos < index)) {
            index = pos
            needleLength = candidate.length
        }
    }
    if (index < 0) return clean.slice(0, maxLen) + '…'
    let start = Math.max(0, index - 30)
    let end = Math.min(clean.length, start + maxLen)
    if (end < index + needleLength) {
        start = Math.max(0, index + needleLength - maxLen)
        end = Math.min(clean.length, start + maxLen)
    }
    return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`
}

function matchedTermsOf(ev: EvalResult): string[] {
    return [...new Set([...ev.matchedStrongTexts, ...ev.matchedBigrams])].slice(0, 8)
}

function escapeFtsTerm(value: string): string {
    return value.replace(/"/g, '""')
}

function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&')
}

const SORT_DESC = (a: SearchResult, b: SearchResult) => b.score - a.score || (b.chapter_number ?? 0) - (a.chapter_number ?? 0)

function searchChapters(projectId: string, units: QueryUnit[], opts: SearchOptions, maxNumber: number): SearchResult[] {
    if (!units.length) return []
    const mode = opts.mode ?? 'manual'

    const ftsParts: string[] = []
    for (const unit of units) {
        if (unit.kind === 'loose') {
            if (unit.norm.length >= 3 && unit.norm.length <= 8) ftsParts.push(`"${escapeFtsTerm(unit.norm)}"`)
            for (const trigram of unit.trigrams) ftsParts.push(`"${escapeFtsTerm(trigram)}"`)
        } else if (!unit.viaLike && unit.norm.length >= 3) {
            ftsParts.push(`"${escapeFtsTerm(unit.norm)}"`)
        }
    }

    let ftsIds: string[] = []
    let ftsOk = true
    if (ftsParts.length) {
        try {
            const ftsQuery = [...new Set(ftsParts)].slice(0, 40).join(' OR ')
            ftsIds = all(`SELECT chapter_id
                          FROM chapter_fts
                          WHERE chapter_fts MATCH ?
                            AND project_id = ?
                          ORDER BY bm25(chapter_fts)
                          LIMIT 300`, ftsQuery, projectId).map(row => String(row.chapter_id))
        } catch {
            ftsOk = false
            ftsIds = []
        }
    }

    let likeIds: string[] = []
    const likeUnits = ftsOk ? units.filter(unit => unit.viaLike) : units
    const patterns = [...new Set(likeUnits.map(unit => `%${escapeLike(unit.text)}%`))].slice(0, 10)
    if (patterns.length) {
        const clauses = patterns.map(() => `(title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR outline LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\')`)
        const strength = patterns.map(() => `(CASE WHEN title LIKE ? ESCAPE '\\' THEN 4 ELSE 0 END + CASE WHEN summary LIKE ? ESCAPE '\\' THEN 3 ELSE 0 END + CASE WHEN outline LIKE ? ESCAPE '\\' THEN 2 ELSE 0 END + CASE WHEN body LIKE ? ESCAPE '\\' THEN 1 ELSE 0 END)`).join(' + ')
        const params: any[] = [projectId]
        for (const pattern of patterns) params.push(pattern, pattern, pattern, pattern)
        for (const pattern of patterns) params.push(pattern, pattern, pattern, pattern)
        likeIds = all(`SELECT id
                       FROM chapters
                       WHERE project_id = ?
                         AND (${clauses.join(' OR ')})
                       ORDER BY (${strength}) DESC, number DESC
                       LIMIT 300`, ...params).map(row => String(row.id))
    }

    const ids: string[] = []
    const seenIds = new Set<string>()
    for (const id of [...ftsIds, ...likeIds]) {
        if (seenIds.has(id)) continue
        seenIds.add(id)
        ids.push(id)
        if (ids.length >= 300) break
    }
    if (!ids.length) return []

    const params: any[] = [projectId, ...ids]
    let sql = `SELECT id, number, title, outline, body, summary
               FROM chapters
               WHERE project_id = ?
                 AND id IN (${ids.map(() => '?').join(',')})`
    if (opts.beforeNumber !== undefined) {
        sql += ' AND number < ?'
        params.push(opts.beforeNumber)
    }
    const excludedIds = opts.exclude?.chapterIds
    const excludedNumbers = opts.exclude?.chapterNumbers
    const weights = {title: 3.0, summary: 2.0, outline: 1.5, body: 1.0}

    const results: SearchResult[] = []
    for (const row of all(sql, ...params)) {
        const number = Number(row.number)
        if (excludedIds?.has(String(row.id)) || excludedNumbers?.has(number)) continue
        const fields = {
            title: String(row.title || ''),
            summary: String(row.summary || ''),
            outline: String(row.outline || ''),
            body: String(row.body || ''),
        }
        const ev = evaluateRow(units, fields, weights, 'title')
        if (ev.score <= 0) continue
        if (mode === 'context' && !passesContextGuard(ev)) continue
        const recency = maxNumber > 0 ? Math.max(0, Math.min(1, number / maxNumber)) : 0
        const snippetField = (['summary', 'outline', 'body'] as const).find(field => (ev.fieldNeedles[field]?.length || 0) > 0)
        const snippet = snippetField
            ? makeSnippet(fields[snippetField], ev.fieldNeedles[snippetField])
            : makeSnippet(fields.summary || fields.outline || fields.body, [])
        results.push({
            kind: 'chapter',
            id: String(row.id),
            title: fields.title || `第 ${number} 章`,
            snippet,
            chapter_id: String(row.id),
            chapter_number: number,
            matched_terms: matchedTermsOf(ev),
            score: ev.score + 0.5 * recency + 0.15,
        })
    }
    return results
}

function pickMemorySnippet(fields: Record<string, string>, needlesByField: Record<string, string[]>, preference: string[]): string {
    const matchedField = preference.find(field => (needlesByField[field]?.length || 0) > 0)
    if (matchedField) return makeSnippet(fields[matchedField] || '', needlesByField[matchedField])
    for (const field of preference) {
        if ((fields[field] || '').trim()) return makeSnippet(fields[field], [])
    }
    return ''
}

function searchMemory(projectId: string, units: QueryUnit[], opts: SearchOptions, maxNumber: number): SearchResult[] {
    if (!units.length) return []
    const mode = opts.mode ?? 'manual'
    const exclude = opts.exclude
    const results: SearchResult[] = []

    const recencyOf = (chapterNumber: number | null | undefined) => {
        if (chapterNumber == null || maxNumber <= 0) return 0
        return 0.5 * Math.max(0, Math.min(1, chapterNumber / maxNumber))
    }
    const push = (result: SearchResult, ev: EvalResult, chapterNumber: number | null | undefined, prior: number) => {
        if (mode === 'context' && !passesContextGuard(ev)) return
        results.push({...result, matched_terms: matchedTermsOf(ev), score: ev.score + recencyOf(chapterNumber) + prior})
    }

    const eventParams: any[] = [projectId]
    let eventSql = `SELECT id, chapter_id, chapter_number, event_type, subject_id, description, story_time
                    FROM events
                    WHERE project_id = ?
                      AND canon_status = 'confirmed'`
    if (opts.beforeNumber !== undefined) {
        eventSql += ' AND chapter_number < ?'
        eventParams.push(opts.beforeNumber)
    }
    const characterNames = new Map<string, string>()
    for (const row of all('SELECT id, name FROM characters WHERE project_id=?', projectId)) {
        characterNames.set(String(row.id), String(row.name || ''))
    }
    for (const row of all(eventSql, ...eventParams)) {
        if (exclude?.eventIds?.has(String(row.id))) continue
        const subjectRaw = String(row.subject_id || '')
        const subject = characterNames.get(subjectRaw) || subjectRaw
        const chapterNumber = row.chapter_number != null ? Number(row.chapter_number) : null
        const fields = {description: String(row.description || ''), subject, time: String(row.story_time || '')}
        const ev = evaluateRow(units, fields, {description: 2.5, subject: 2.0, time: 1.5}, 'subject')
        if (ev.score <= 0) continue
        push({
            kind: 'event',
            id: String(row.id),
            title: subject || String(row.event_type || '事件'),
            snippet: pickMemorySnippet(fields, ev.fieldNeedles, ['description', 'subject', 'time']),
            chapter_id: row.chapter_id ? String(row.chapter_id) : null,
            chapter_number: chapterNumber,
            matched_terms: [],
            score: 0,
        }, ev, chapterNumber, 0.10)
    }

    const knowledgeParams: any[] = [projectId]
    let knowledgeSql = `SELECT id, chapter_id, chapter_number, character_name, fact, source
                        FROM knowledge_changes
                        WHERE project_id = ?
                          AND canon_status = 'confirmed'`
    if (opts.beforeNumber !== undefined) {
        knowledgeSql += ' AND chapter_number < ?'
        knowledgeParams.push(opts.beforeNumber)
    }
    for (const row of all(knowledgeSql, ...knowledgeParams)) {
        if (exclude?.knowledgeIds?.has(String(row.id))) continue
        const chapterNumber = row.chapter_number != null ? Number(row.chapter_number) : null
        const fields = {fact: String(row.fact || ''), character_name: String(row.character_name || ''), source: String(row.source || '')}
        const ev = evaluateRow(units, fields, {fact: 2.5, character_name: 2.0, source: 1.0}, 'character_name')
        if (ev.score <= 0) continue
        push({
            kind: 'knowledge',
            id: String(row.id),
            title: fields.character_name || '人物认知',
            snippet: pickMemorySnippet(fields, ev.fieldNeedles, ['fact', 'character_name', 'source']),
            chapter_id: row.chapter_id ? String(row.chapter_id) : null,
            chapter_number: chapterNumber,
            matched_terms: [],
            score: 0,
        }, ev, chapterNumber, 0.10)
    }

    const foreshadowParams: any[] = [projectId]
    let foreshadowSql = `SELECT id, label, description, introduced_chapter, planned_payoff, status
                         FROM foreshadowings
                         WHERE project_id = ?`
    if (mode === 'context') {
        foreshadowSql += " AND status <> 'abandoned'"
        if (opts.beforeNumber !== undefined) {
            foreshadowSql += ' AND introduced_chapter < ?'
            foreshadowParams.push(opts.beforeNumber)
        }
    }
    for (const row of all(foreshadowSql, ...foreshadowParams)) {
        if (exclude?.foreshadowingIds?.has(String(row.id))) continue
        const chapterNumber = row.introduced_chapter != null ? Number(row.introduced_chapter) : null
        const fields = {label: String(row.label || ''), description: String(row.description || ''), planned_payoff: String(row.planned_payoff || '')}
        const ev = evaluateRow(units, fields, {label: 2.5, description: 2.0, planned_payoff: 1.0}, 'label')
        if (ev.score <= 0) continue
        push({
            kind: 'foreshadowing',
            id: String(row.id),
            title: fields.label || '伏笔',
            snippet: pickMemorySnippet(fields, ev.fieldNeedles, ['description', 'planned_payoff', 'label']),
            chapter_id: null,
            chapter_number: chapterNumber,
            matched_terms: [],
            score: 0,
        }, ev, chapterNumber, 0.10)
    }

    if (mode === 'manual') {
        for (const row of all('SELECT id, name, aliases_json, role, profile, current_state_json FROM characters WHERE project_id=?', projectId)) {
            const fields = {
                name: String(row.name || ''),
                aliases: parseAliases(row.aliases_json).join(' '),
                profile: String(row.profile || ''),
                state: String(row.current_state_json || ''),
            }
            const ev = evaluateRow(units, fields, {name: 2.5, aliases: 2.5, profile: 1.5, state: 1.0}, 'name')
            if (ev.score <= 0) continue
            const suffix = String(row.role || '').trim()
            push({
                kind: 'character',
                id: String(row.id),
                title: suffix ? `${fields.name} · ${suffix}` : fields.name,
                snippet: pickMemorySnippet(fields, ev.fieldNeedles, ['profile', 'state', 'name', 'aliases']),
                chapter_id: null,
                chapter_number: null,
                matched_terms: [],
                score: 0,
            }, ev, null, 0.08)
        }
        for (const row of all('SELECT id, name, aliases_json, entity_type, profile, current_state_json FROM entities WHERE project_id=?', projectId)) {
            const fields = {
                name: String(row.name || ''),
                aliases: parseAliases(row.aliases_json).join(' '),
                profile: String(row.profile || ''),
                state: String(row.current_state_json || ''),
            }
            const ev = evaluateRow(units, fields, {name: 2.5, aliases: 2.5, profile: 1.5, state: 1.0}, 'name')
            if (ev.score <= 0) continue
            const suffix = String(row.entity_type || '').trim()
            push({
                kind: 'entity',
                id: String(row.id),
                title: suffix ? `${fields.name} · ${suffix}` : fields.name,
                snippet: pickMemorySnippet(fields, ev.fieldNeedles, ['profile', 'state', 'name', 'aliases']),
                chapter_id: null,
                chapter_number: null,
                matched_terms: [],
                score: 0,
            }, ev, null, 0.08)
        }
    }

    return results
}

function limitManual(results: SearchResult[], limit: number): SearchResult[] {
    const sorted = [...results].sort(SORT_DESC)
    const cap = Math.max(2, Math.ceil(limit / 2))
    const picked: SearchResult[] = []
    const counts = new Map<string, number>()
    const leftovers: SearchResult[] = []
    for (const result of sorted) {
        if (picked.length >= limit) break
        const count = counts.get(result.kind) || 0
        if (count < cap) {
            picked.push(result)
            counts.set(result.kind, count + 1)
        } else {
            leftovers.push(result)
        }
    }
    for (const result of leftovers) {
        if (picked.length >= limit) break
        picked.push(result)
    }
    return picked.sort(SORT_DESC)
}

const CONTEXT_CAPS: Record<SearchResultKind, number> = {chapter: 4, event: 2, knowledge: 2, foreshadowing: 1, character: 0, entity: 0}
const CONTEXT_BUDGET = 1100

function limitContext(results: SearchResult[]): SearchResult[] {
    const sorted = [...results].sort(SORT_DESC)
    const picked: SearchResult[] = []
    const counts = new Map<string, number>()
    let chars = 0
    for (const result of sorted) {
        if (picked.length >= 6) break
        const cap = CONTEXT_CAPS[result.kind] || 0
        const count = counts.get(result.kind) || 0
        if (count >= cap) continue
        if (chars + result.snippet.length > CONTEXT_BUDGET) continue
        picked.push(result)
        counts.set(result.kind, count + 1)
        chars += result.snippet.length
    }
    return picked.sort(SORT_DESC)
}

export function searchProject(projectId: string, rawQuery: string, opts: SearchOptions = {}): SearchResult[] {
    const mode = opts.mode ?? 'manual'
    const analyzed = analyzeQuery(projectId, rawQuery)
    if (!analyzed.units.length) return []
    const maxRow = all('SELECT COALESCE(MAX(number), 0) AS n FROM chapters WHERE project_id=?', projectId)[0]
    const baseMax = Number(maxRow?.n || 0)
    const maxNumber = mode === 'context' && opts.beforeNumber !== undefined
        ? Math.min(baseMax, Math.max(1, opts.beforeNumber - 1))
        : baseMax
    const results = [
        ...searchChapters(projectId, analyzed.units, opts, maxNumber),
        ...searchMemory(projectId, analyzed.units, opts, maxNumber),
    ]
    if (!results.length) return []
    if (mode === 'context') return limitContext(results)
    const limit = Math.max(1, Math.min(30, Number(opts.limit || 10)))
    return limitManual(results, limit)
}
