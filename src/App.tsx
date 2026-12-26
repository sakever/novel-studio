'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {BookOpen, FilePlus2, Plus} from 'lucide-react'
import {readDraftStream} from './draftStream'
import {Toaster} from '@/components/ui/sonner'
import {TooltipProvider} from '@/components/ui/tooltip'
import {Button} from '@/components/ui/button'
import {Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle} from '@/components/ui/empty'
import {ResizableHandle, ResizablePanel, ResizablePanelGroup} from '@/components/ui/resizable'
import {Sheet, SheetContent, SheetTitle} from '@/components/ui/sheet'
import Sidebar from '@/components/layouts/Sidebar'
import Topbar from '@/components/layouts/Topbar'
import OfflineBanner from '@/components/layouts/OfflineBanner'
import PageHeader from '@/components/composed/PageHeader'
import ChapterDesk from '@/components/studio/ChapterDesk'
import ChapterInfoRail from '@/components/studio/ChapterInfoRail'
import WorldView from '@/components/world/WorldView'
import CharactersView from '@/components/characters/CharactersView'
import MemoryView from '@/components/memory/MemoryView'
import ProposalCard from '@/components/memory/ProposalCard'
import MethodologyLibrary from '@/components/methodology/MethodologyLibrary'
import ProjectModal, {EMPTY_PROJECT_FORM, type ProjectForm} from '@/components/modals/ProjectModal'
import CharacterModal, {EMPTY_CHARACTER_FORM, type CharacterForm} from '@/components/modals/CharacterModal'
import EntityModal, {EMPTY_ENTITY_FORM, type EntityForm} from '@/components/modals/EntityModal'
import GenerateCharacterModal from '@/components/modals/GenerateCharacterModal'
import GenerateSettingsModal from '@/components/modals/GenerateSettingsModal'
import ReviewModal from '@/components/modals/ReviewModal'
import PromptModal from '@/components/modals/PromptModal'
import InputModal, {type InputModalState} from '@/components/modals/InputModal'
import DirtyNavDialog from '@/components/modals/DirtyNavDialog'
import ConflictDialog, {type ConflictInfo} from '@/components/modals/ConflictDialog'
import ModelConfirmDialog, {type ModelConfirmInfo} from '@/components/modals/ModelConfirmDialog'
import {api, isConflict, isOfflineError} from '@/lib/api'
import {flash} from '@/lib/toast'
import {formatNumber, rowsFromState, stateFromRows} from '@/lib/utils'
import {useHotkeys} from '@/hooks/useHotkeys'
import {useMediaQuery} from '@/hooks/useMediaQuery'
import type {
    Chapter, Character, EditorTab, Entity, GeneratedCharacter, GeneratedCharactersResult, GeneratedSettings, Health, Memory, ModalKey, Preview, Project, Proposal, SearchResult, ViewKey,
} from '@/lib/types'

const LAST_PROJECT_KEY = 'novel-studio:lastProjectId'

function App() {
    const [health, setHealth] = useState<Health | null>(null)
    const [projects, setProjects] = useState<Project[]>([])
    const [project, setProject] = useState<Project | null>(null)
    const [originalProject, setOriginalProject] = useState<Project | null>(null)
    const [chapters, setChapters] = useState<Chapter[]>([])
    const [chapter, setChapter] = useState<Chapter | null>(null)
    const [memory, setMemory] = useState<Memory | null>(null)
    const [proposals, setProposals] = useState<Proposal[]>([])
    const [preview, setPreview] = useState<Preview | null>(null)
    const stream = useRef<AbortController | null>(null)
    const inFlight = useRef(false)
    const [view, setView] = useState<ViewKey>('studio')
    const [busy, setBusy] = useState('')
    const [modal, setModal] = useState<ModalKey>(null)
    const [reviewText, setReviewText] = useState('')
    const [activeEditor, setActiveEditor] = useState<EditorTab>('outline')
    const [navigation, setNavigation] = useState<(() => void | Promise<void>) | null>(null)
    const [mobileNav, setMobileNav] = useState(false)
    const [offline, setOffline] = useState(false)
    const [projectForm, setProjectForm] = useState<ProjectForm>(EMPTY_PROJECT_FORM)
    const [characterForm, setCharacterForm] = useState<CharacterForm>(EMPTY_CHARACTER_FORM)
    const [entityForm, setEntityForm] = useState<EntityForm>(EMPTY_ENTITY_FORM)
    const [inputModal, setInputModal] = useState<InputModalState | null>(null)
    const [genQuery, setGenQuery] = useState('')
    const [genInstruction, setGenInstruction] = useState('')
    const [characterPreview, setCharacterPreview] = useState<GeneratedCharactersResult | null>(null)
    const [settingsIdea, setSettingsIdea] = useState('')
    const [settingsInstruction, setSettingsInstruction] = useState('')
    const [settingsPreview, setSettingsPreview] = useState<GeneratedSettings | null>(null)
    const [conflict, setConflict] = useState<ConflictInfo | null>(null)
    const [modelConfirm, setModelConfirm] = useState<ModelConfirmInfo | null>(null)
    const [promptPreview, setPromptPreview] = useState<{system: string; user: string; model: string} | null>(null)
    const [fillResult, setFillResult] = useState<{fragment: string; instruction: string} | null>(null)
    const wideStudio = useMediaQuery('(min-width: 1280px)')

    const loadProjects = useCallback(async (preferredId?: string) => {
        const [p, h] = await Promise.all([api.listProjects(), api.health()])
        setProjects(p)
        setHealth(h)
        const selected = p.find(x => x.id === preferredId) || p[0]
        if (selected) await loadProject(selected.id)
        else {
            setProject(null);
            setOriginalProject(null);
            setChapters([]);
            setChapter(null);
            setMemory(null)
        }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const loadProject = useCallback(async (id: string) => {
        const [p, c, m, props] = await Promise.all([
            api.getProject(id), api.getChapters(id), api.getMemory(id), api.getProposals(id),
        ])
        setProject(p);
        setOriginalProject(p);
        setChapters(c);
        setMemory(m);
        setProposals(props)
        setChapter(prev => prev && c.some(x => x.id === prev.id) ? (c.find(x => x.id === prev.id) || null) : (c[c.length - 1] || null))
        localStorage.setItem(LAST_PROJECT_KEY, id)
    }, [])

    useEffect(() => {
        loadProjects(localStorage.getItem(LAST_PROJECT_KEY) ?? undefined).then(() => setOffline(false)).catch(e => {
            if (isOfflineError(e)) setOffline(true); else flash(e.message, 'error')
        })
        return () => stream.current?.abort()
    }, [loadProjects])

    const run = async (key: string, fn: () => Promise<void>) => {
        if (inFlight.current) return
        inFlight.current = true
        setBusy(key)
        try {
            await fn()
        } catch (e) {
            if (!isConflict(e)) flash(e instanceof Error ? e.message : '操作失败', 'error')
        } finally {
            inFlight.current = false
            setBusy('')
        }
    }

    const reconnect = () => run('reconnect', async () => {
        await loadProjects(project?.id)
        setOffline(false)
        flash('应用服务已重新连接')
    })

    /** 调用模型接口前的二次确认：用户点击确认后才执行 action */
    const confirmModelCall = (title: string, body: string, confirmLabel: string, action: () => void) => {
        const modeNote = health?.llm_configured
            ? `将调用模型「${health.llm_model || '未配置模型'}」，会产生相应的 API 调用费用。`
            : '当前未配置模型（演示模式），不会发起真实模型调用，将返回演示内容。'
        setModelConfirm({
            title,
            detail: `${body}\n\n${modeNote}`,
            confirmLabel,
            onConfirm: () => {
                setModelConfirm(null)
                action()
            },
        })
    }

    // ---------- 章节与保存（expected_revision 乐观并发，409 走冲突对话框） ----------
    const original = chapters.find(c => c.id === chapter?.id)
    const dirty = !!chapter && !!original
        && ['title', 'outline', 'body'].some(key => chapter[key as 'title' | 'outline' | 'body'] !== original[key as 'title' | 'outline' | 'body'])
    const worldDirty = !!project && !!originalProject
        && (['title', 'genre', 'platform', 'premise', 'world_bible', 'style_guide', 'story_outline'] as const)
            .some(key => project[key] !== originalProject[key])
        || (!!project && !!originalProject && project.target_words !== originalProject.target_words)

    const saveChapter = async (updates?: Partial<Chapter>): Promise<Chapter | null | undefined> => {
        if (!project || !chapter) return
        if (!updates && !dirty) return chapter
        const {title, outline, body} = chapter
        try {
            const saved = await api.patchChapter(project.id, chapter.id,
                {...(updates ?? {title, outline, body}), expected_revision: chapter.updated_at})
            setChapter(saved)
            setChapters(prev => prev.map(x => x.id === saved.id ? saved : x))
            return saved
        } catch (e) {
            if (isConflict(e)) {
                setConflict({
                    scope: `「${chapter.title}」在其他地方（可能是另一个浏览器标签页）保存过`,
                    localText: updates?.body ?? (body || (updates?.outline ?? (outline || title))),
                    onReload: async () => {
                        setPreview(null)
                        await loadProject(project.id)
                    },
                })
                throw e
            }
            throw e
        }
    }

    const saveAndFlash = () => run('save', async () => {
        await saveChapter()
        flash('章节已保存')
    })

    const navigate = (action: () => void | Promise<void>) => {
        if (inFlight.current) return
        const go = async () => {
            setPreview(null);
            await action()
        }
        if (dirty || worldDirty || preview) setNavigation(() => go)
        else void run('navigate', go)
    }

    const chooseChapter = (next: Chapter) => navigate(() => {
        setChapter(next)
        setView('studio')
        setActiveEditor(next.body ? 'body' : 'outline')
        setMobileNav(false)
    })

    // ---------- 章纲 / 正文生成 ----------
    const openChapterModal = () => navigate(() => setInputModal({
        type: 'chapter',
        value: `第 ${(chapters[chapters.length - 1]?.number ?? 0) + 1} 章`
    }))
    const openOutlineModal = () => setInputModal({type: 'outline', value: ''})
    const openDemo = () => navigate(async () => {
        const demo = await api.openDemo()
        await loadProjects(demo.id)
        setActiveEditor('outline')
        setView('studio')
    })

    const submitInputModal = () => {
        if (!project || !inputModal) return
        if (inputModal.type === 'chapter') {
            const title = inputModal.value.trim()
            void run('create-chapter', async () => {
                const created = await api.createChapter(project.id, title || '未命名章节')
                setInputModal(null)
                await loadProject(project.id)
                setChapter(created)
                setView('studio')
                setActiveEditor('outline')
                flash('章节已创建')
            })
            return
        }
        if (!chapter) return
        const currentProject = project
        const currentChapter = chapter
        const instruction = inputModal.value.trim()
        confirmModelCall(
            '调用模型生成章纲？',
            '将把项目设定、已批准记忆和你的剧情意图发送给模型生成章纲。生成的章纲先进入预览，采用后才会写入。',
            '开始生成',
            () => void run('outline', async () => {
                const saved = await saveChapter()
                const result = await api.generateOutline(currentProject.id, currentChapter.id, instruction)
                setInputModal(null)
                setPreview({
                    chapterId: currentChapter.id,
                    field: 'outline',
                    text: '',
                    outline: result.outline,
                    revision: saved?.updated_at === result.source_revision ? result.source_revision : undefined,
                    label: result.is_demo ? '演示章纲' : '章纲预览'
                })
                setActiveEditor('outline')
            }),
        )
    }

    // SSE 正文生成：delta 先进缓冲，每 120ms 批量刷新到 state，避免长文每字重渲染
    const generateDraft = () => confirmModelCall(
        '调用模型生成正文？',
        '将把项目设定、已批准记忆和本章章纲发送给模型，流式生成正文预览，可能耗时较长。生成期间可随时停止，采用后才会写入正文。',
        '开始生成',
        () => run('draft', async () => {
            if (!project || !chapter) return
            const saved = await saveChapter()
            const controller = new AbortController()
            stream.current = controller
            setActiveEditor('body')
            setPreview({chapterId: chapter.id, field: 'body', text: '', label: '正在生成正文…'})
            let buffered = ''
            const flush = () => {
                if (!buffered) return
                const add = buffered
                buffered = ''
                setPreview(current => current && {...current, text: current.text + add})
            }
            const timer = window.setInterval(flush, 120)
            try {
                const response = await fetch(
                    `/api/projects/${project.id}/chapters/${chapter.id}/generate-draft-stream`, {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: '{}',
                        signal: controller.signal,
                    })
                const result = await readDraftStream(response, text => {
                    if (!controller.signal.aborted) buffered += text
                })
                flush()
                if (!controller.signal.aborted) setPreview(current => current && {
                    ...current,
                    revision: saved?.updated_at === result.source_revision ? result.source_revision : undefined,
                    label: result.is_demo ? '演示正文' : '正文预览',
                })
            } catch (error) {
                flush()
                setPreview(current => current && {
                    ...current,
                    label: controller.signal.aborted ? '已停止，可复制已生成片段' : '生成中断，可复制已生成片段'
                })
                if (!controller.signal.aborted) throw error
            } finally {
                window.clearInterval(timer)
                stream.current = null
            }
        }),
    )

    // 采用预览：仅当预览属于当前章、修订版本一致且无未保存修改时写入（不变量）
    const adoptPreview = () => run('adopt', async () => {
        if (!chapter || !preview || preview.chapterId !== chapter.id || preview.revision !== chapter.updated_at || dirty) return
        const value = preview.outline ? JSON.stringify(preview.outline) : preview.text
        await saveChapter(preview.field === 'outline' ? {outline: value} : {body: value, status: 'draft'})
        setPreview(null)
        flash('已采用并保存')
    })

    const review = () => confirmModelCall(
        '调用模型审查本章？',
        '将把本章正文及相关设定发送给模型做一致性审稿，结果只在弹窗中展示，不会自动修改正文。',
        '开始审查',
        () => run('review', async () => {
            if (!project || !chapter) return
            await saveChapter()
            const result = await api.review(project.id, chapter.id)
            setReviewText(result.review + (result.warnings.length
                ? '\n\n## 规则检查提示\n' + result.warnings.map(w => `- [${w.level}] ${w.message}`).join('\n')
                : '\n\n规则检查未发现已编码的高风险问题。'))
            setModal('review')
        }),
    )

    const extractMemory = () => confirmModelCall(
        '调用模型提取本章记忆？',
        '将把本章正文发送给模型提取摘要、事件、伏笔与人物状态。结果会作为待审核提案保存，需你批准后才会写入正式记忆。',
        '开始提取',
        () => run('memory', async () => {
            if (!project || !chapter) return
            await saveChapter()
            const result = await api.extractMemory(project.id, chapter.id)
            await loadProject(project.id)
            flash(result.is_demo ? '演示记忆待确认' : '本章记忆待确认')
            setActiveEditor('memory')
        }),
    )

    // ---------- 入参预览 / 片段填充 ----------
    const viewPrompt = () => run('prompt', async () => {
        if (!project || !chapter) return
        await saveChapter()
        const result = await api.draftPrompt(project.id, chapter.id, {target_words: 2500})
        setPromptPreview(result)
    })

    const fillFragment = () => confirmModelCall(
        '调用模型填充 {} 片段？',
        '将把本章正文和 {} 占位片段发送给模型补写。结果会先展示在片段补写区，回填并保存后才会写入正文。',
        '开始补写',
        () => run('fill', async () => {
            if (!project || !chapter) return
            await saveChapter()
            const result = await api.fillFragment(project.id, chapter.id, {body: chapter.body})
            setFillResult(result)
            setActiveEditor('body')
        }),
    )

    const applyFill = () => {
        if (!chapter || !fillResult) return
        const next = chapter.body.replace(/\{[\s\S]*?\}/, fillResult.fragment)
        setChapter({...chapter, body: next})
        setFillResult(null)
        flash('片段已回填到正文，记得保存（Ctrl+S）')
    }

    const copyFill = async () => {
        if (!fillResult) return
        await navigator.clipboard.writeText(fillResult.fragment)
        flash('片段已复制')
    }

    const deleteProject = (id: string) => run('delete-project', async () => {
        await api.deleteProject(id)
        setProject(null); setOriginalProject(null); setChapters([]); setChapter(null); setMemory(null); setProposals([])
        await loadProjects()
        flash('小说已删除')
    })

    const approveProposal = (id: string) => run(`approve-${id}`, async () => {
        if (!project) return
        try {
            await api.approveProposal(project.id, id)
        } catch (e) {
            if (isConflict(e)) {
                setConflict({
                    scope: '这条提案对应的是旧版正文。正文在提取后被改动过，需要重新提取记忆',
                    localText: chapter?.body || '',
                    onReload: async () => {
                        setPreview(null)
                        await loadProject(project.id)
                    },
                })
                return
            }
            throw e
        }
        await loadProject(project.id)
        flash('已批准记忆提案，摘要与事件写入正式记忆')
    })

    const rejectProposal = (id: string) => run('reject', async () => {
        if (!project) return
        await api.rejectProposal(project.id, id)
        setProposals(items => items.map(item => item.id === id ? {...item, status: 'rejected'} : item))
        setMemory(current => current && {...current, pending_proposals: Math.max(0, current.pending_proposals - 1)})
        flash('已丢弃提案')
    })

    // ---------- 记忆手动编辑 ----------
    const reloadMemory = useCallback(async () => {
        if (!project) return
        const [m, props] = await Promise.all([api.getMemory(project.id), api.getProposals(project.id)])
        setMemory(m)
        setProposals(props)
    }, [project])

    const editMemory = async (fn: (projectId: string) => Promise<unknown>) => {
        if (!project) return
        try {
            await fn(project.id)
            await reloadMemory()
        } catch (e) {
            if (!isConflict(e)) flash(e instanceof Error ? e.message : '保存记忆失败', 'error')
        }
    }

    const editSummary = (chapterId: string, summary: string, expectedRevision: string) =>
        editMemory(id => api.patchChapter(id, chapterId, {summary, expected_revision: expectedRevision}))
    const updateEvent = (id: string, patch: Record<string, unknown>) =>
        editMemory(projectId => api.updateMemoryEvent(projectId, id, patch))
    const deleteEvent = (id: string) => editMemory(projectId => api.deleteMemoryEvent(projectId, id))
    const updateForeshadowing = (id: string, patch: Record<string, unknown>) =>
        editMemory(projectId => api.updateForeshadowing(projectId, id, patch))
    const deleteForeshadowing = (id: string) => editMemory(projectId => api.deleteForeshadowing(projectId, id))
    const updateKnowledge = (id: string, patch: Record<string, unknown>) =>
        editMemory(projectId => api.updateKnowledge(projectId, id, patch))
    const deleteKnowledge = (id: string) => editMemory(projectId => api.deleteKnowledge(projectId, id))

    const saveProjectSettings = () => run('save-project', async () => {
        if (!project) return
        const updated = await api.updateProject(project.id, {
            title: project.title, genre: project.genre, platform: project.platform,
            target_words: project.target_words, premise: project.premise,
            world_bible: project.world_bible, style_guide: project.style_guide, story_outline: project.story_outline,
        })
        setProject(updated)
        setOriginalProject(updated)
        setProjects(prev => prev.map(p => p.id === updated.id ? {...p, ...updated} : p))
        flash('设定已保存到本地')
    })

    // ---------- 人物 / 实体 ----------
    const openCharacterEditor = (c?: Character) => {
        setCharacterForm(c ? {
            id: c.id, name: c.name || '', role: c.role || '', profile: c.profile || '',
            status: c.status || 'alive', state_rows: rowsFromState(c.current_state), effective_chapter: '',
        } : EMPTY_CHARACTER_FORM)
        setModal('character')
    }
    const openEntityEditor = (e?: Entity) => {
        setEntityForm(e ? {
            id: e.id, entity_type: e.entity_type || 'item', name: e.name || '', profile: e.profile || '',
            status: e.status || 'active', state_rows: rowsFromState(e.current_state), effective_chapter: '',
        } : EMPTY_ENTITY_FORM)
        setModal('entity')
    }
    const openGenerateCharacter = () => {
        setGenQuery('')
        setGenInstruction('')
        setCharacterPreview(null)
        setModal('generate-character')
    }
    const closeGenerateCharacter = () => {
        if (inFlight.current) return
        setModal(null)
        setCharacterPreview(null)
    }
    const generateCharacters = () => confirmModelCall(
        '调用模型生成人物？',
        '将把故事基础、世界观、大纲、已有人物与近期剧情上下文，以及按你的输入检索到的章节与已批准记忆片段发送给模型，生成一位或多位人物候选。结果先进入预览，你确认或修改后才保存入库。',
        '生成人物',
        () => void run('generate-character', async () => {
            if (!project) return
            const result = await api.generateCharacters(project.id, {
                query: genQuery.trim(),
                instruction: genInstruction.trim(),
            })
            setCharacterPreview(result)
            flash(result.is_demo
                ? '已生成演示人物，请确认或修改后保存；配置模型 API 可按上下文生成专属人物'
                : `已生成 ${result.characters.length} 位人物候选，请确认或修改后保存`)
        }),
    )
    const saveGeneratedCharacters = (characters: GeneratedCharacter[]) => void run('save-generated-characters', async () => {
        if (!project) return
        if (!characters.length) throw new Error('请至少保留一位要保存的人物')
        if (characters.some(c => !c.name.trim())) throw new Error('请填写人物名称')
        await api.saveCharacters(project.id, characters)
        await loadProject(project.id)
        setCharacterPreview(null)
        setModal(null)
        flash(`已保存 ${characters.length} 位人物`)
    })
    const saveCharacter = () => run('character', async () => {
        if (!project || !characterForm.name.trim()) throw new Error('请填写人物名称')
        const current_state = stateFromRows(characterForm.state_rows)
        await api.saveCharacter(project.id, characterForm.id || undefined, {
            name: characterForm.name, role: characterForm.role, profile: characterForm.profile,
            status: characterForm.status, current_state,
            ...(characterForm.effective_chapter ? {effective_chapter: Number(characterForm.effective_chapter)} : {}),
        })
        await loadProject(project.id)
        setModal(null)
        flash(characterForm.id ? '人物档案已更新' : '人物档案已创建')
    })
    const saveEntity = () => run('entity', async () => {
        if (!project || !entityForm.name.trim()) throw new Error('请填写实体名称')
        const current_state = stateFromRows(entityForm.state_rows)
        await api.saveEntity(project.id, entityForm.id || undefined, {
            entity_type: entityForm.entity_type, name: entityForm.name, profile: entityForm.profile,
            status: entityForm.status, current_state,
            ...(entityForm.effective_chapter ? {effective_chapter: Number(entityForm.effective_chapter)} : {}),
        })
        await loadProject(project.id)
        setModal(null)
        flash(entityForm.id ? '实体档案已更新' : '实体档案已创建')
    })

    const createProject = (alsoGenerate = false) => run('create-project', async () => {
        if (!projectForm.title.trim()) throw new Error('请先填写小说名称')
        const idea = projectForm.premise.trim()
        const created = await api.createProject(projectForm)
        setModal(null)
        setProjectForm(EMPTY_PROJECT_FORM)
        await loadProjects(created.id)
        if (alsoGenerate) {
            setView('world')
            setSettingsIdea(idea)
            setSettingsInstruction('')
            setSettingsPreview(null)
            setModal('generate-settings')
            flash('小说项目已创建，可开始生成初始设定')
        } else {
            setView('studio')
            flash('小说项目已创建')
        }
    })

    // ---------- 世界观设定生成 ----------
    const openGenerateSettings = () => {
        setSettingsIdea('')
        setSettingsInstruction('')
        setSettingsPreview(null)
        setModal('generate-settings')
    }
    const closeGenerateSettings = () => {
        if (inFlight.current) return
        setModal(null)
        setSettingsPreview(null)
    }
    const generateSettings = () => {
        if (!settingsIdea.trim()) {
            flash('请先输入故事想法或灵感', 'error')
            return
        }
        confirmModelCall(
            '调用模型生成项目设定？',
            '将把你的故事想法和当前项目设定发送给模型，生成故事基础、世界运行规则、全书大纲与文风档案。结果先进入预览，你确认采用后才写入当前草稿。',
            '开始生成',
            () => void run('generate-settings', async () => {
                if (!project) return
                const result = await api.generateSettings(project.id, {
                    idea: settingsIdea.trim(),
                    instruction: settingsInstruction.trim(),
                    current: {
                        title: project.title, genre: project.genre, platform: project.platform,
                        premise: project.premise, world_bible: project.world_bible,
                        story_outline: project.story_outline, style_guide: project.style_guide,
                    },
                })
                setSettingsPreview(result.settings)
                flash(result.is_demo ? '已生成演示设定，请确认或修改后应用' : '设定候选已生成，请确认或修改后应用')
            }),
        )
    }
    const applySettings = (patch: Partial<Project>) => {
        if (!project) return
        setProject({...project, ...patch})
        setSettingsPreview(null)
        setModal(null)
        flash('已应用生成设定到当前页面，检查后点击「保存设定」')
    }

    const onSearch = async (query: string) => {
        if (!project) return []
        return api.search(project.id, query)
    }

    // ---------- 全局交互 ----------
    const confirmed = proposals.some(p => p.chapter_id === chapter?.id && p.status === 'approved')
    const adoptReady = !!preview && !!chapter && preview.chapterId === chapter.id
        && preview.revision === chapter.updated_at && !dirty && !busy
        && (preview.field === 'outline' || !!preview.text.trim())
    useHotkeys([
        {
            combo: 'mod+s', handler: () => {
                if (view === 'studio' && dirty && !busy && chapter) void saveAndFlash()
            }
        },
        {combo: 'mod+enter', handler: () => adoptReady && adoptPreview()},
        {
            combo: 'escape', handler: () => {
                if (modelConfirm) return
                if (inputModal && !busy) setInputModal(null)
            }
        },
    ])

    // 有未保存内容（章节或设定）时，关闭/刷新页面前提醒
    useEffect(() => {
        if (!dirty && !worldDirty) return
        const guard = (e: BeforeUnloadEvent) => {
            e.preventDefault()
            e.returnValue = ''
        }
        window.addEventListener('beforeunload', guard)
        return () => window.removeEventListener('beforeunload', guard)
    }, [dirty, worldDirty])

    // ---------- 渲染 ----------
    const percent = project ? Math.min(100, Math.round(((project.total_words || 0) / (project.target_words || 1)) * 100)) : 0
    const totalWordCount = project?.total_words || chapters.reduce((n, c) => n + (c.word_count || 0), 0)
    const pendingProposals = proposals.filter(p => p.status === 'pending')

    const proposalCard = (p: Proposal) => <ProposalCard key={p.id} proposal={p} chapters={chapters} project={project}
                                                        busy={busy} dirty={dirty}
                                                        replacesConfirmed={proposals.some(item => item.chapter_id === p.chapter_id && item.status === 'approved' && item.id !== p.id)}
                                                        onApprove={approveProposal} onReject={rejectProposal}/>

    const chooseSearchResult = (r: SearchResult) => {
        const found = chapters.find(c => c.id === r.chapter_id)
            || (r.chapter_number != null ? chapters.find(c => c.number === r.chapter_number) : undefined)
        if (found && found.id !== chapter?.id) chooseChapter(found)
    }

    const studioHeader = project ? <PageHeader className="mb-4 shrink-0" eyebrow="CREATIVE WORKSPACE" title={project.title}
        description={<>{chapters.length} 章 · {formatNumber(totalWordCount)} 字 · 目标完成 {percent}%</>}
        action={<Button variant="outline" onClick={openChapterModal}><FilePlus2 size={16}/>新建章节</Button>}/> : null

    const studioMain = <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        {chapter ? (
            <ChapterDesk chapter={chapter} preview={preview} busy={busy} dirty={dirty}
                         confirmed={confirmed} tab={activeEditor} onTab={setActiveEditor}
                         onEdit={edits => setChapter({...chapter, ...edits})}
                         onPreview={setPreview} onSave={saveAndFlash} onAdopt={adoptPreview}
                         onStop={() => stream.current?.abort()} onOutline={openOutlineModal}
                         onDraft={generateDraft} onReview={review} onExtract={extractMemory}
                         onFill={fillFragment}
                         proposals={pendingProposals.filter(p => p.chapter_id === chapter.id).map(proposalCard)}
                         onNext={() => {
                             const next = chapters.find(c => c.number > chapter.number)
                             if (next) chooseChapter(next); else openChapterModal()
                         }}/>
        ) : (
            <Empty className="flex-1 border border-dashed border-line">
                <EmptyHeader>
                    <EmptyMedia variant="icon"><BookOpen size={20}/></EmptyMedia>
                    <EmptyTitle>故事从第一章开始</EmptyTitle>
                    <EmptyDescription>先写下第一个冲突，其他设定可以随时补充。</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                    <Button onClick={openChapterModal}><Plus size={16}/>新建第一章</Button>
                </EmptyContent>
            </Empty>
        )}
    </div>

    const studioRail = chapter ? <div className="w-full space-y-4">
        <ChapterInfoRail chapter={chapter} project={project} busy={busy}
                         confirmed={confirmed}
                         pendingCount={pendingProposals.filter(p => p.chapter_id === chapter.id).length}
                         onOutline={openOutlineModal}
                         onDraft={generateDraft} onReview={review}
                         onExtract={extractMemory}
                         onViewPrompt={viewPrompt} onFill={fillFragment}
                         fillResult={fillResult}
                         onApplyFill={applyFill} onCopyFill={copyFill}
                         onSearch={onSearch} onChooseSearchResult={chooseSearchResult}/>
    </div> : null

    const sidebarProps = {
        projects, project, chapters, chapterId: chapter?.id, view, pendingProposals: pendingProposals.length,
        onSelectProject: (id: string) => navigate(async () => {
            await loadProject(id)
            setView('studio')
            setActiveEditor('outline')
            setMobileNav(false)
        }),
        onNewProject: () => navigate(() => setModal('project')),
        onView: (next: ViewKey) => {
            setView(next)
            setMobileNav(false)
        },
        onChooseChapter: chooseChapter,
        onNewChapter: openChapterModal,
        onRefresh: () => project && navigate(() => loadProject(project.id)),
        onDeleteProject: deleteProject,
    }

    return <TooltipProvider delayDuration={300}>
        <div className="flex h-dvh overflow-hidden">
            <aside className="hidden lg:block"><Sidebar {...sidebarProps}/></aside>
            <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
                <Topbar view={view} health={health} project={project} chapter={chapter} offline={offline}
                        dirty={dirty} busy={busy}
                        onHelp={() => flash('建议流程：项目设定 → 章纲 → 正文 → 审稿 → 提取并审核记忆。快捷键：Ctrl+S 保存，Ctrl+Enter 采用预览。', 'info')}
                        onOpenNav={() => setMobileNav(true)}
                        onNewChapter={openChapterModal}
                        onSave={() => void saveAndFlash()}/>
                {offline && <OfflineBanner busy={busy === 'reconnect'} onReconnect={reconnect}/>}

                {!project ? <div className="flex flex-1 flex-col items-center justify-center px-6 py-10">
                    <Empty className="max-w-lg border-0">
                        <EmptyHeader>
                            <EmptyMedia variant="icon"><BookOpen size={24}/></EmptyMedia>
                            <EmptyTitle>开始写第一章</EmptyTitle>
                            <EmptyDescription>从一句故事设想开始，或打开示例，试写并确认一章。</EmptyDescription>
                        </EmptyHeader>
                        <EmptyContent>
                            <div className="flex gap-3">
                                <Button size="lg" onClick={() => setModal('project')}><Plus size={17}/>创建小说</Button>
                                <Button size="lg" variant="outline" onClick={openDemo}
                                        disabled={!!busy || offline}>打开示例</Button>
                            </div>
                        </EmptyContent>
                    </Empty>
                </div> : <>
                    {view === 'studio' && (wideStudio ? (
                        <div className="mx-auto flex h-[calc(100dvh-4rem)] w-full max-w-[1680px] flex-col overflow-hidden px-4 py-5 lg:px-7">
                            {studioHeader}
                            <div className="flex min-h-0 flex-1 gap-4">
                                {chapter && studioRail ? (
                                    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
                                        <ResizablePanel defaultSize="74%" minSize="55%" className="flex h-full min-h-0 min-w-0 flex-col">
                                            {studioMain}
                                        </ResizablePanel>
                                        <ResizableHandle withHandle className="mx-3 my-2 bg-transparent after:bg-transparent"/>
                                        <ResizablePanel defaultSize="26%" minSize="260px" maxSize="420px"
                                                         className="h-full min-h-0 overflow-y-auto pb-1 pl-0.5 pr-1">
                                            {studioRail}
                                        </ResizablePanel>
                                    </ResizablePanelGroup>
                                ) : studioMain}
                            </div>
                        </div>
                    ) : (
                        <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 lg:px-7">
                            {studioHeader}
                            {studioMain}
                            {studioRail}
                        </div>
                    ))}
                    {view === 'world' && (
                        <WorldView project={project} busy={busy} worldDirty={worldDirty}
                                   onEdit={patch => setProject({...project, ...patch})}
                                   onSave={saveProjectSettings}
                                   onGenerate={openGenerateSettings}/>
                    )}
                    {view === 'characters' && (
                        <CharactersView memory={memory} onEditCharacter={openCharacterEditor}
                                        onEditEntity={openEntityEditor}
                                        onGenerate={openGenerateCharacter}/>
                    )}
                    {view === 'memory' && (
                        <MemoryView memory={memory}
                                    onGoStudio={() => setView('studio')}
                                    onEditSummary={editSummary}
                                    onUpdateEvent={updateEvent} onDeleteEvent={deleteEvent}
                                    onUpdateForeshadowing={updateForeshadowing} onDeleteForeshadowing={deleteForeshadowing}
                                    onUpdateKnowledge={updateKnowledge} onDeleteKnowledge={deleteKnowledge}>
                            {pendingProposals.map(proposalCard)}
                        </MemoryView>
                    )}
                    {view === 'methodology' && <MethodologyLibrary/>}
                </>}
            </main>
        </div>

        {/* 移动端侧栏 */}
        <Sheet open={mobileNav} onOpenChange={setMobileNav}>
            <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">导航</SheetTitle>
                <Sidebar {...sidebarProps}/>
            </SheetContent>
        </Sheet>

        <DirtyNavDialog open={!!navigation} dirty={dirty || worldDirty} hasPreview={!!preview} busy={!!busy}
                        onStay={() => setNavigation(null)}
                        onDiscard={() => run('navigate', async () => {
                            setChapter(original ?? null)
                            setProject(originalProject)
                            await navigation?.()
                            setNavigation(null)
                        })}
                        onSaveAndLeave={() => run('navigate', async () => {
                            await saveChapter()
                            if (worldDirty && project) {
                                const updated = await api.updateProject(project.id, {
                                    title: project.title, genre: project.genre, platform: project.platform,
                                    target_words: project.target_words, premise: project.premise,
                                    world_bible: project.world_bible, style_guide: project.style_guide,
                                    story_outline: project.story_outline,
                                })
                                setProject(updated)
                                setOriginalProject(updated)
                                setProjects(prev => prev.map(p => p.id === updated.id ? {...p, ...updated} : p))
                            }
                            await navigation?.()
                            setNavigation(null)
                        })}/>
        <ConflictDialog conflict={conflict} onClose={() => setConflict(null)}/>

        <ProjectModal open={modal === 'project'} form={projectForm} busy={busy}
                      onForm={patch => setProjectForm({...projectForm, ...patch})}
                      onCancel={() => setModal(null)} onSubmit={() => createProject(false)}
                      onCreateAndGenerate={() => createProject(true)}/>
        {project && <GenerateSettingsModal project={project} open={modal === 'generate-settings'} busy={busy}
                                           idea={settingsIdea} instruction={settingsInstruction} preview={settingsPreview}
                                           onIdea={setSettingsIdea} onInstruction={setSettingsInstruction}
                                           onCancel={closeGenerateSettings} onSubmit={generateSettings}
                                           onReset={() => setSettingsPreview(null)} onApply={applySettings}/>}
        <CharacterModal open={modal === 'character'} form={characterForm} busy={busy}
                        onForm={patch => setCharacterForm({...characterForm, ...patch})}
                        onCancel={() => setModal(null)} onSubmit={saveCharacter}/>
        <EntityModal open={modal === 'entity'} form={entityForm} busy={busy}
                     onForm={patch => setEntityForm({...entityForm, ...patch})}
                     onCancel={() => setModal(null)} onSubmit={saveEntity}/>
        <GenerateCharacterModal open={modal === 'generate-character'} query={genQuery} instruction={genInstruction}
                                preview={characterPreview} busy={busy}
                                onQuery={setGenQuery} onInstruction={setGenInstruction}
                                onCancel={closeGenerateCharacter} onSubmit={generateCharacters}
                                onReset={() => setCharacterPreview(null)} onSave={saveGeneratedCharacters}/>
        <ReviewModal open={modal === 'review'} reviewText={reviewText} onCancel={() => setModal(null)}/>
        <PromptModal open={!!promptPreview} model={promptPreview?.model || ''}
                     system={promptPreview?.system || ''} user={promptPreview?.user || ''}
                     onCancel={() => setPromptPreview(null)}/>
        <InputModal state={inputModal} busy={busy}
                    onValue={value => setInputModal(current => current && {...current, value})}
                    onCancel={() => setInputModal(null)} onSubmit={submitInputModal}/>
        <ModelConfirmDialog request={modelConfirm} onCancel={() => setModelConfirm(null)}/>
        <Toaster position="bottom-right" richColors/>
    </TooltipProvider>
}

export default App
