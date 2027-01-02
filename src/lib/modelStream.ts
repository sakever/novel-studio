export type ModelStreamDone = { is_demo?: boolean; model?: string }

/**
 * 读取服务端代理的模型流式响应（SSE）：
 * delta 增量回调，reasoning 思考过程回调，error 抛错，done 返回模型与是否为演示模式。
 */
export async function readModelStream(
    response: Response,
    onDelta: (text: string) => void,
    onReasoning?: (text: string) => void,
): Promise<ModelStreamDone> {
    if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(typeof error.detail === 'string' ? error.detail : `生成失败 (${response.status})`)
    }
    if (!response.body) throw new Error('服务没有返回生成内容流')
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let pending = ''
    try {
        while (true) {
            const {value, done} = await reader.read()
            if (done) throw new Error('生成意外中断，已保留已生成内容')
            pending += value
            let boundary = /\r?\n\r?\n/.exec(pending)
            while (boundary) {
                const lines = pending.slice(0, boundary.index).split(/\r?\n/)
                pending = pending.slice(boundary.index + boundary[0].length)
                const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim()
                const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
                if (data) {
                    const payload = JSON.parse(data)
                    if (event === 'delta' && typeof payload.text === 'string') onDelta(payload.text)
                    if (event === 'reasoning' && typeof payload.text === 'string') onReasoning?.(payload.text)
                    if (event === 'error') throw new Error(payload.message || '模型生成失败')
                    if (event === 'done') return payload as ModelStreamDone
                }
                boundary = /\r?\n\r?\n/.exec(pending)
            }
        }
    } finally {
        await reader.cancel().catch(() => undefined)
        reader.releaseLock()
    }
}
