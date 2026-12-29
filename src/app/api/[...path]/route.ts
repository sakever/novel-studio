import {ApiFault, createDraftStream, createPromptStream, dispatchApi} from '@/lib/server/novel-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

type RouteContext = { params: Promise<{ path: string[] }> }

async function handle(request: Request, context: RouteContext) {
    try {
        const {path} = await context.params
        const segments = (path || []).map(segment => decodeURIComponent(segment))
        const method = request.method.toUpperCase()
        let body: any = {}
        if (method !== 'GET' && method !== 'HEAD') {
            try {
                body = await request.json()
            } catch {
                body = {}
            }
        }
        if (method === 'POST' && segments[0] === 'projects' && segments[2] === 'chapters' && segments[4] === 'generate-draft-stream') {
            return await createDraftStream(segments[1], segments[3], body, request.signal)
        }
        if (method === 'POST' && segments[0] === 'projects' && segments.length === 3 && segments[2] === 'generate-stream') {
            return await createPromptStream(segments[1], body, request.signal)
        }
        const result = await dispatchApi(method, segments, body)
        return Response.json(result, {headers: {'Cache-Control': 'no-store'}})
    } catch (error) {
        if (error instanceof ApiFault) return Response.json({detail: error.message}, {status: error.status})
        console.error('[Novel Studio API]', error)
        return Response.json({detail: error instanceof Error ? error.message : '服务器内部错误'}, {status: 500})
    }
}

export const GET = handle
export const POST = handle
export const PATCH = handle
export const DELETE = handle
