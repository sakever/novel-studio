export type Project = {
    id: string;
    title: string;
    genre: string;
    platform: string;
    target_words: number;
    premise: string;
    world_bible: string;
    style_guide: string;
    story_outline: string;
    chapter_count?: number;
    total_words?: number;
    is_demo?: boolean
}
export type Chapter = {
    id: string;
    project_id: string;
    number: number;
    title: string;
    outline: string;
    body: string;
    summary: string;
    status: string;
    word_count: number;
    updated_at: string
}
export type Health = { status: string; llm_configured: boolean; llm_model: string; llm_protocol: string; mode: string }
export type Character = {
    id: string;
    name: string;
    role: string;
    profile: string;
    status: string;
    current_state: Record<string, string>;
    history?: HistoryEntry[]
}
export type Entity = {
    id: string;
    entity_type: string;
    name: string;
    profile: string;
    status: string;
    current_state: Record<string, string>;
    history?: HistoryEntry[]
}
export type HistoryEntry = { chapter_number?: number; field: string; before_value?: string; after_value: string }
export type WorldSettingCategory = 'basic' | 'rules' | 'outline' | 'style'
export type WorldSetting = {
    id: string;
    project_id?: string;
    category: WorldSettingCategory;
    parent_id: string | null;
    title: string;
    content: string;
    sort_order: number;
    created_at?: string;
    updated_at?: string
}
export type Memory = {
    characters: Character[];
    entities: Entity[];
    world_settings: WorldSetting[];
    events: any[];
    knowledge_changes: any[];
    foreshadowings: any[];
    summaries: any[];
    pending_proposals: number
}
export type Proposal = { id: string; status: string; payload: any; chapter_id: string; is_demo?: boolean }
export type StateRow = { key: string; value: string }
export type ViewKey = 'studio' | 'world' | 'characters' | 'memory' | 'methodology'
export type ModalKey = 'project' | 'character' | 'entity' | 'review' | 'generate-character' | 'generate-settings' | null

export type GeneratedSettings = {
    title: string;
    genre: string;
    platform: string;
    premise: string;
    world_bible: string;
    story_outline: string;
    style_guide: string
}

export type Methodology = {
    id: string;
    title: string;
    category: string;
    genres: string[];
    summary: string;
    source_note: string;
    content: string;
    enabled: boolean;
    is_builtin: boolean;
    sort_order?: number
}

export type SearchResultKind = 'chapter' | 'event' | 'knowledge' | 'foreshadowing' | 'character' | 'entity'
export type SearchResult = {
    kind: SearchResultKind;
    id: string;
    title: string;
    snippet: string;
    chapter_id?: string | null;
    chapter_number?: number | null;
    matched_terms: string[];
    score: number
}

export type GeneratedCharacter = {
    name: string;
    role: string;
    profile: string;
    aliases: string[];
    status: string;
    current_state: Record<string, string>
}

export type GeneratedCharactersResult = {
    characters: GeneratedCharacter[];
    search_matches: SearchResult[];
    conflicts: string[];
    is_demo: boolean
}
