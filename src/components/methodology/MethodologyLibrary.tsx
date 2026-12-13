import {useEffect, useState} from 'react'
import type {FormEvent} from 'react'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {api} from '@/lib/api'
import {cn} from '@/lib/utils'
import type {Methodology} from '@/lib/types'

type Draft = { title: string; content: string; enabled_override: boolean | null }

const fieldClass = 'w-full rounded-md border border-input bg-panel-raised px-3 py-2 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring'

function Entry({item, projectId, onChange}: {
    item: Methodology;
    projectId?: string;
    onChange: (item: Methodology) => void
}) {
    const [draft, setDraft] = useState<Draft | null>(null)
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const research = item.status === 'research-required'

    const finish = (message: string) => {
        setError('')
        setNotice(message)
        setPending(false)
    }

    const persist = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!draft || !projectId || pending) return
        setPending(true)
        setError('')
        setNotice('')
        const changes: Partial<Draft> = {}
        if (draft.title.trim() !== item.title) changes.title = draft.title.trim()
        if (draft.content !== item.content) changes.content = draft.content
        if (draft.enabled_override !== (item.enabled_override ?? null)) changes.enabled_override = draft.enabled_override
        try {
            onChange(await api.patchMethodology(projectId, item.id, changes) as Methodology)
            setDraft(null)
            finish('已保存到当前小说')
        } catch (err) {
            setError(err instanceof Error ? err.message : '保存失败，请重试')
            setPending(false)
        }
    }

    const restoreDefaults = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!projectId || pending) return
        setPending(true)
        setError('')
        setNotice('')
        try {
            onChange(await api.deleteMethodology(projectId, item.id) as Methodology)
            finish('已恢复默认设置')
        } catch (err) {
            setError(err instanceof Error ? err.message : '恢复失败，请重试')
            setPending(false)
        }
    }

    return <details className="rounded-lg border border-line bg-panel px-4 py-3 text-sm">
        <summary className="flex cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1">
                <strong className="block font-serif">{item.title}</strong>
                <small className="block truncate text-xs text-muted-foreground">{item.summary}</small>
            </span>
            <Badge variant="outline"
                   className={cn('shrink-0 text-[11px]',
                       research ? 'border-amber/40 text-amber' : item.enabled ? 'border-moss/40 text-moss' : 'text-muted-foreground')}>
                {research ? '只读' : projectId ? (item.enabled ? '已启用' : '未启用') : item.category}
            </Badge>
        </summary>
        <div className="mt-3 space-y-3 border-t border-line pt-3">
            {error && <p role="alert" className="text-xs text-danger">{error}</p>}
            {notice && <p role="status" className="text-xs text-moss">{notice}</p>}
            {!research && <p className="text-xs text-muted-foreground">适用题材：{item.genres.includes('*') ? '通用' : item.genres.join('、')}</p>}
            <p className="text-xs text-muted-foreground">{item.source_note}</p>
            {draft ? (
                <form onSubmit={persist} className="space-y-3">
                    <fieldset disabled={pending} className="space-y-3">
                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-muted-foreground">标题</span>
                            <input required maxLength={120} value={draft.title} className={fieldClass}
                                   onChange={event => setDraft({...draft, title: event.target.value})}/>
                        </label>
                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-muted-foreground">生成时使用</span>
                            <select value={draft.enabled_override === null ? 'default' : String(draft.enabled_override)}
                                    className={fieldClass}
                                    onChange={event => setDraft({
                                        ...draft,
                                        enabled_override: event.target.value === 'default' ? null : event.target.value === 'true'
                                    })}>
                                <option value="default">随题材设置（当前{item.default_enabled ? '启用' : '停用'}）</option>
                                <option value="true">启用</option>
                                <option value="false">停用</option>
                            </select>
                        </label>
                        <label className="block space-y-1.5">
                            <span className="text-xs font-medium text-muted-foreground">创作指导</span>
                            <textarea rows={10} maxLength={12000} value={draft.content} className={fieldClass + ' font-serif'}
                                      onChange={event => setDraft({...draft, content: event.target.value})}/>
                        </label>
                        <div className="flex gap-2">
                            <Button type="submit" size="sm" disabled={!draft.title.trim() || !draft.content.trim()}>
                                {pending ? '正在保存…' : '保存到当前小说'}
                            </Button>
                            <Button type="button" variant="outline" size="sm"
                                    onClick={() => { setDraft(null); setError('') }}>取消编辑</Button>
                        </div>
                    </fieldset>
                </form>
            ) : (
                <>
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-panel-raised px-3 py-2.5 font-serif text-[13px] leading-relaxed">{item.content}</pre>
                    {projectId && !research && (
                        <form onSubmit={restoreDefaults} className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" disabled={pending}
                                    onClick={() => { setError(''); setNotice(''); setDraft({title: item.title, content: item.content, enabled_override: item.enabled_override ?? null}) }}>
                                编辑项目设置
                            </Button>
                            <Button type="submit" variant="outline" size="sm" disabled={pending}>
                                {pending ? '正在恢复…' : '恢复默认设置'}
                            </Button>
                        </form>
                    )}
                </>
            )}
        </div>
    </details>
}

function Library({projectId}: { projectId: string | undefined }) {
    const [items, setItems] = useState<Methodology[] | null>(null)
    const [error, setError] = useState('')
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        api.listMethodologies(projectId)
            .then(data => { if (!controller.signal.aborted) setItems(data as Methodology[]) })
            .catch(err => {
                if (!controller.signal.aborted) {
                    setError(err instanceof TypeError || err.message.includes('无法连接')
                        ? '无法连接本地服务，请确认 Novel Studio 已启动后重试。' : err.message)
                }
            })
        return () => controller.abort()
    }, [projectId, attempt])

    const renderEntry = (item: Methodology) => (
        <Entry key={item.id} item={item} projectId={projectId}
               onChange={updated => setItems(current => current?.map(entry => entry.id === updated.id ? updated : entry) ?? null)}/>
    )
    const craft = items?.filter(item => item.status !== 'research-required')
    const research = items?.filter(item => item.status === 'research-required')

    return <div className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-6">
            <div className="text-[11px] tracking-widest text-muted-foreground">METHODOLOGY</div>
            <h1 className="font-serif text-xl">创作方法论</h1>
            <p className="mt-1 text-sm text-muted-foreground">
                {projectId ? '编辑当前小说的创作指导，选择生成时参考的方法包。' : '浏览内置方法包。选择小说后可编辑项目设置。'}
            </p>
        </div>
        {error && (
            <div className="mb-4 flex items-center gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm">
                <p role="alert" className="flex-1">{error}</p>
                <Button variant="outline" size="sm" onClick={() => { setError(''); setAttempt(value => value + 1) }}>重试</Button>
            </div>
        )}
        {!items && !error && <p role="status" className="text-sm text-muted-foreground">正在加载方法库…</p>}
        {items?.length === 0 && <p className="text-sm text-muted-foreground">暂无方法包。</p>}
        {!!craft?.length && (
            <section className="space-y-3">
                <h3 className="font-serif text-base">创作指导</h3>
                {craft.map(renderEntry)}
            </section>
        )}
        {!!research?.length && (
            <section className="mt-8 space-y-3">
                <div>
                    <h3 className="font-serif text-base">平台调研</h3>
                    <p className="text-xs text-muted-foreground">供作者查阅。待核实的资料不会发送给生成模型。</p>
                </div>
                {research.map(renderEntry)}
            </section>
        )}
    </div>
}

export default function LibraryWrapper({projectId}: { projectId: string | undefined }) {
    // 切换项目时强制重置内部编辑状态（与原实现 key 重挂载语义一致）
    return <Library key={projectId ?? 'catalog'} projectId={projectId}/>
}
