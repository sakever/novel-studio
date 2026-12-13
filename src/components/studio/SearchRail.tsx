import {Search} from 'lucide-react'
import {useState} from 'react'
import {Button} from '@/components/ui/button'

type Props = {
    busy: string
    onSearch: (query: string) => Promise<any[]>
    onChoose: (chapterId: string) => void
}

/** 右侧栏：搜索前文（FTS5 关键词检索） */
export default function SearchRail(p: Props) {
    const [text, setText] = useState('')
    const [results, setResults] = useState<any[]>([])
    const search = async () => {
        if (!text.trim()) return
        setResults(await p.onSearch(text))
    }
    return <div className="rounded-lg border border-line bg-panel p-4 text-sm">
        <details>
            <summary className="cursor-pointer text-xs font-medium tracking-wide text-muted-foreground">搜索前文</summary>
            <div className="mt-3 flex gap-2">
                <input aria-label="搜索前文" value={text} onChange={e => setText(e.target.value)}
                       onKeyDown={e => e.key === 'Enter' && search()}
                       placeholder="人物、物品、事件"
                       className="min-w-0 flex-1 rounded-md border border-input bg-panel-raised px-2.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-ring"/>
                <Button variant="outline" size="icon" className="size-8 shrink-0" aria-label="搜索"
                        onClick={search} disabled={!!p.busy}>
                    <Search size={15}/>
                </Button>
            </div>
            {results.length > 0 &&
                <div className="mt-3 space-y-1">
                    {results.map(r => (
                        <button key={r.id} type="button"
                                className="w-full rounded-md px-2 py-1.5 text-left hover:bg-white/5"
                                onClick={() => p.onChoose(r.id)}>
                            <b className="block text-xs">第 {r.number} 章 · {r.title}</b>
                            <small className="text-muted-foreground">{r.summary || '暂无摘要'}</small>
                        </button>
                    ))}
                </div>}
        </details>
    </div>
}
