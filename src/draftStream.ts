export type DraftDone = { source_revision: string; is_demo: boolean; model: string }

export async function readDraftStream(response: Response, onDelta: (text: string) => void): Promise<DraftDone> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(typeof error.detail === 'string' ? error.detail : `生成失败 (${response.status})`)
  }
  if (!response.body) throw new Error('服务没有返回正文流')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error('正文生成意外中断，可复制已生成的片段')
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
          if (event === 'error') throw new Error(payload.message || '正文生成失败')
          if (event === 'done' && typeof payload.source_revision === 'string') return payload as DraftDone
        }
        boundary = /\r?\n\r?\n/.exec(pending)
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
