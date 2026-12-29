import type {Chapter, Character, GeneratedCharacter, GeneratedCharactersResult, GeneratedSettings, Health, Memory, Methodology, Project, Proposal, SearchResult} from './types'
import type {PromptTemplate, PromptTemplateInput} from './prompt-workbench/types'

export const API = '/api'
export const OFFLINE_MESSAGE = '无法连接 Novel Studio。请确认 Next.js 应用已启动，然后重试。'

export class ApiError extends Error {
    status?: number

    constructor(message: string, status?: number) {
        super(message)
        this.status = status
    }
}

export const isOfflineError = (e: unknown) => e instanceof Error && e.message === OFFLINE_MESSAGE
export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response
    try {
        res = await fetch(`${API}${path}`, {
            ...init,
            headers: {'Content-Type': 'application/json', ...(init?.headers || {})},
        })
    } catch {
        throw new ApiError(OFFLINE_MESSAGE)
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new ApiError(data.detail || data.message || `请求失败 (${res.status})`, res.status)
    return data as T
}

export const api = {
    health: () => request<Health>('/health'),
    listProjects: () => request<Project[]>('/projects'),
    getProject: (id: string) => request<Project>(`/projects/${id}`),
    updateProject: (id: string, patch: Partial<Project>) =>
        request<Project>(`/projects/${id}`, {method: 'PATCH', body: JSON.stringify(patch)}),
    createProject: (form: Partial<Project>) =>
        request<Project>('/projects', {method: 'POST', body: JSON.stringify(form)}),
    deleteProject: (id: string) =>
        request<{deleted: boolean}>(`/projects/${id}`, {method: 'DELETE'}),
    openDemo: () => request<Project>('/demo', {method: 'POST'}),
    getChapters: (id: string) => request<Chapter[]>(`/projects/${id}/chapters`),
    createChapter: (projectId: string, title: string) =>
        request<Chapter>(`/projects/${projectId}/chapters`, {method: 'POST', body: JSON.stringify({title})}),
    patchChapter: (projectId: string, chapterId: string, patch: Partial<Chapter> & { expected_revision: string }) =>
        request<Chapter>(`/projects/${projectId}/chapters/${chapterId}`, {
            method: 'PATCH',
            body: JSON.stringify(patch)
        }),
    generateOutline: (projectId: string, chapterId: string, instruction: string) =>
        request<{ outline: any; source_revision: string; is_demo: boolean }>(
            `/projects/${projectId}/chapters/${chapterId}/generate-outline`,
            {method: 'POST', body: JSON.stringify({instruction})}),
    review: (projectId: string, chapterId: string) =>
        request<{ review: string; warnings: any[]; is_demo: boolean }>(
            `/projects/${projectId}/chapters/${chapterId}/review`, {method: 'POST'}),
    draftPrompt: (projectId: string, chapterId: string, payload: { instruction?: string; target_words?: number }) =>
        request<{ system: string; user: string; model: string; llm_configured: boolean }>(
            `/projects/${projectId}/chapters/${chapterId}/draft-prompt`,
            {method: 'POST', body: JSON.stringify(payload)}),
    fillFragment: (projectId: string, chapterId: string, payload: { body: string }) =>
        request<{ fragment: string; instruction: string; is_demo: boolean; source_revision: string }>(
            `/projects/${projectId}/chapters/${chapterId}/fill-fragment`,
            {method: 'POST', body: JSON.stringify(payload)}),
    extractMemory: (projectId: string, chapterId: string) =>
        request<{ id: string; payload: any; is_demo: boolean }>(
            `/projects/${projectId}/chapters/${chapterId}/extract-memory`, {method: 'POST'}),
    getMemory: (id: string) => request<Memory>(`/projects/${id}/memory`),
    getProposals: (id: string) => request<Proposal[]>(`/projects/${id}/memory/proposals`),
    approveProposal: (projectId: string, id: string) =>
        request(`/projects/${projectId}/memory/proposals/${id}/approve`, {method: 'POST'}),
    rejectProposal: (projectId: string, id: string) =>
        request(`/projects/${projectId}/memory/proposals/${id}/reject`, {method: 'POST'}),
    updateMemoryEvent: (projectId: string, id: string, patch: Record<string, unknown>) =>
        request(`/projects/${projectId}/memory/events/${id}`, {method: 'PATCH', body: JSON.stringify(patch)}),
    deleteMemoryEvent: (projectId: string, id: string) =>
        request(`/projects/${projectId}/memory/events/${id}`, {method: 'DELETE'}),
    updateForeshadowing: (projectId: string, id: string, patch: Record<string, unknown>) =>
        request(`/projects/${projectId}/memory/foreshadowings/${id}`, {method: 'PATCH', body: JSON.stringify(patch)}),
    deleteForeshadowing: (projectId: string, id: string) =>
        request(`/projects/${projectId}/memory/foreshadowings/${id}`, {method: 'DELETE'}),
    updateKnowledge: (projectId: string, id: string, patch: Record<string, unknown>) =>
        request(`/projects/${projectId}/memory/knowledge/${id}`, {method: 'PATCH', body: JSON.stringify(patch)}),
    deleteKnowledge: (projectId: string, id: string) =>
        request(`/projects/${projectId}/memory/knowledge/${id}`, {method: 'DELETE'}),
    generateCharacters: (projectId: string, payload: { query: string; instruction?: string }) =>
        request<GeneratedCharactersResult>(
            `/projects/${projectId}/characters/generate`,
            {method: 'POST', body: JSON.stringify(payload)}),
    saveCharacters: (projectId: string, characters: GeneratedCharacter[]) =>
        request<Character[]>(
            `/projects/${projectId}/characters/batch`,
            {method: 'POST', body: JSON.stringify({characters})}),
    generateSettings: (projectId: string, payload: { idea: string; instruction?: string; current?: Partial<Project> }) =>
        request<{ settings: GeneratedSettings; is_demo: boolean }>(
            `/projects/${projectId}/settings/generate`,
            {method: 'POST', body: JSON.stringify(payload)}),
    saveCharacter: (projectId: string, characterId: string | undefined, payload: Record<string, unknown>) =>
        characterId
            ? request(`/projects/${projectId}/characters/${characterId}`, {
                method: 'PATCH',
                body: JSON.stringify(payload)
            })
            : request(`/projects/${projectId}/characters`, {method: 'POST', body: JSON.stringify(payload)}),
    deleteCharacter: (projectId: string, characterId: string) =>
        request<{deleted: boolean; id: string}>(`/projects/${projectId}/characters/${characterId}`, {method: 'DELETE'}),
    saveEntity: (projectId: string, entityId: string | undefined, payload: Record<string, unknown>) =>
        entityId
            ? request(`/projects/${projectId}/entities/${entityId}`, {method: 'PATCH', body: JSON.stringify(payload)})
            : request(`/projects/${projectId}/entities`, {method: 'POST', body: JSON.stringify(payload)}),
    deleteEntity: (projectId: string, entityId: string) =>
        request<{deleted: boolean; id: string}>(`/projects/${projectId}/entities/${entityId}`, {method: 'DELETE'}),
    saveWorldSetting: (projectId: string, settingId: string | undefined, payload: Record<string, unknown>) =>
        settingId
            ? request(`/projects/${projectId}/world-settings/${settingId}`, {method: 'PATCH', body: JSON.stringify(payload)})
            : request(`/projects/${projectId}/world-settings`, {method: 'POST', body: JSON.stringify(payload)}),
    saveWorldSettingsBatch: (projectId: string, items: Array<Record<string, unknown>>) =>
        request(`/projects/${projectId}/world-settings/batch`, {method: 'POST', body: JSON.stringify({items})}),
    deleteWorldSetting: (projectId: string, settingId: string) =>
        request<{deleted: boolean; id: string; removed: number}>(`/projects/${projectId}/world-settings/${settingId}`, {method: 'DELETE'}),
    importWorldSettings: (projectId: string, sections: Array<{category: string; markdown: string}>) =>
        request<{world_settings: Array<Record<string, unknown>>}>(`/projects/${projectId}/world-settings/import`, {
            method: 'POST', body: JSON.stringify({sections}),
        }),
    search: (projectId: string, query: string, limit = 10) =>
        request<SearchResult[]>(`/projects/${projectId}/search`, {method: 'POST', body: JSON.stringify({query, limit})}),
    // 方法库（全局，存于数据库）
    listMethodologies: () =>
        request<Methodology[]>('/methodologies'),
    createMethodology: (data: Record<string, unknown>) =>
        request('/methodologies', {method: 'POST', body: JSON.stringify(data)}),
    patchMethodology: (id: string, patch: Record<string, unknown>) =>
        request(`/methodologies/${encodeURIComponent(id)}`, {method: 'PATCH', body: JSON.stringify(patch)}),
    deleteMethodology: (id: string) =>
        request(`/methodologies/${encodeURIComponent(id)}`, {method: 'DELETE'}),
    // 提示词拼接工作台：任务模板（素材树由 <project>/<memory>/<methodology> 派生，不单独存储）
    listPromptTemplates: (projectId: string) =>
        request<PromptTemplate[]>(`/projects/${projectId}/prompt-templates`),
    createPromptTemplate: (projectId: string, payload: PromptTemplateInput) =>
        request<PromptTemplate>(`/projects/${projectId}/prompt-templates`, {method: 'POST', body: JSON.stringify(payload)}),
    updatePromptTemplate: (projectId: string, templateId: string, payload: Partial<PromptTemplateInput> & {expected_revision: string}) =>
        request<PromptTemplate>(`/projects/${projectId}/prompt-templates/${encodeURIComponent(templateId)}`, {
            method: 'PATCH', body: JSON.stringify(payload),
        }),
    deletePromptTemplate: (projectId: string, templateId: string) =>
        request<{deleted: boolean}>(`/projects/${projectId}/prompt-templates/${encodeURIComponent(templateId)}`, {method: 'DELETE'}),
    restoreDefaultTemplates: (projectId: string) =>
        request<PromptTemplate[]>(`/projects/${projectId}/prompt-templates/restore-defaults`, {method: 'POST', body: '{}'}),
    // 直接调用已配置模型生成：返回 SSE 流，由 readModelStream 解析
    generateStream: async (projectId: string, payload: {prompt: string; system?: string}, signal?: AbortSignal) => {
        try {
            return await fetch(`${API}/projects/${projectId}/generate-stream`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(payload),
                signal,
            })
        } catch (error) {
            if (signal?.aborted) throw error
            throw new ApiError(OFFLINE_MESSAGE)
        }
    },
}
