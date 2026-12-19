import {Search} from 'lucide-react'
import {useState} from 'react'
import {Button} from '@/components/ui/button'
import type {SearchResult, SearchResultKind} from '@/lib/types'

type Props = {
    busy: string
    onSearch: (query: string) => Promise<SearchResult[]>
    onChoose: (result: SearchResult) => void
}

const KIND_LABEL: Record<SearchResultKind, string> = {
    chapter: '章节', event: '事件', knowledge: '人物认知', foreshadowing: '伏笔', character: '人物', entity: '实体',
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function Highlight({text, terms}: { text: string; terms: string[] }) {
    const clean = [...new Set(terms.map(term => term.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
    if (!clean.length || !text) return <>{text}</>
    const parts = text.split(new RegExp(`(${clean.map(escapeRegex).join('|')})`, 'gi'))
    return <>{parts.map((part, index) => index % 2 === 1
        ? <mark key={index} className="rounded bg-primary/25 px-0.5 text-foreground">{part}</mark>
        : part)}</>
}

/** 右侧栏：搜索前文与已批准记忆（章节 + 结构化记忆，本地词法检索） */
export default function SearchRail(p: Props) {
    const [text, setText] = useState('')
    const [results, setResults] = useState<SearchResult[]>([])
    const [loading, setLoading] = useState(false)
    const [searched, setSearched] = useState(false)
    const [error, setError] = useState('')
    const search = async () => {
        const query = text.trim()
        if (!query || loading) return
        setLoading(true)
        setError('')
        try {
            setResults(await p.onSearch(query))
            setSearched(true)
        } catch (e) {
            setResults([])
            setSearched(true)
            setError(e instanceof Error ? e.message : '搜索失败')
        } finally {
            setLoading(false)
        }
    }
    return <div className="wb-panel p-4 text-sm">
        <details>
            <summary className="cursor-pointer text-xs font-semibold tracking-wide text-muted-foreground">搜索前文</summary>
            <div className="mt-3 flex gap-2">
                <input aria-label="搜索前文" value={text} onChange={e => setText(e.target.value)}
                       onKeyDown={e => e.key === 'Enter' && search()}
                       placeholder="人物、物品、事件"
                       className="min-w-0 flex-1 rounded-[9px] border border-line bg-panel-raised px-2.5 py-2 text-[13px] outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20"/>
                <Button variant="outline" size="icon" className="size-9 shrink-0" aria-label="搜索"
                        onClick={search} disabled={!!p.busy || loading}>
                    <Search size={15}/>
                </Button>
            </div>
            {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
            {!error && searched && !loading && results.length === 0 &&
                <p className="mt-3 text-xs text-muted-foreground">未找到匹配内容</p>}
            {results.length > 0 &&
                <div className="mt-3 space-y-1">
                    {results.map(r => {
                        const clickable = r.chapter_id != null || r.chapter_number != null
                        const content = <>
                            <span className="flex items-center gap-1.5">
                                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary/90">{KIND_LABEL[r.kind]}</span>
                                {r.chapter_number != null &&
                                    <span className="text-[10px] text-muted-foreground">第 {r.chapter_number} 章</span>}
                            </span>
                            <b className="mt-1 block text-xs">{r.title}</b>
                            {r.snippet &&
                                <small className="mt-0.5 block leading-relaxed text-muted-foreground">
                                    <Highlight text={r.snippet} terms={r.matched_terms}/>
                                </small>}
                        </>
                        return clickable
                            ? <button key={`${r.kind}:${r.id}`} type="button"
                                      className="w-full rounded-[9px] px-2 py-1.5 text-left transition-colors hover:bg-primary/10"
                                      onClick={() => p.onChoose(r)}>
                                {content}
                            </button>
                            : <div key={`${r.kind}:${r.id}`} className="w-full rounded-[9px] px-2 py-1.5 text-left">
                                {content}
                            </div>
                    })}
                </div>}
        </details>
    </div>
}
