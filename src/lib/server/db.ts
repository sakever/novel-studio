import {randomUUID} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {markdownToWorldSettingForest, type WorldSettingSeedNode} from '../world-settings'
import type {WorldSettingCategory} from '../types'

const projectRoot = process.cwd()
const dataDirRaw = process.env.NOVEL_STUDIO_DATA_DIR || './data'
export const DATA_DIR = path.isAbsolute(dataDirRaw) ? dataDirRaw : path.resolve(projectRoot, dataDirRaw)
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects')
const DB_PATH = path.join(DATA_DIR, 'novel_studio.sqlite3')

mkdirSync(DATA_DIR, {recursive: true})
mkdirSync(PROJECTS_DIR, {recursive: true})

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, genre TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT '番茄小说', target_words INTEGER NOT NULL DEFAULT 2000000,
  premise TEXT NOT NULL DEFAULT '', world_bible TEXT NOT NULL DEFAULT '',
  style_guide TEXT NOT NULL DEFAULT '', story_outline TEXT NOT NULL DEFAULT '',
  is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '', outline TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'planning',
  word_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(project_id, number)
);
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL, aliases_json TEXT NOT NULL DEFAULT '[]', role TEXT NOT NULL DEFAULT '',
  profile TEXT NOT NULL DEFAULT '', current_state_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'alive', updated_chapter INTEGER, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entities (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL DEFAULT 'item', name TEXT NOT NULL, aliases_json TEXT NOT NULL DEFAULT '[]',
  profile TEXT NOT NULL DEFAULT '', current_state_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active', updated_chapter INTEGER, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS world_settings (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'rules' CHECK (category IN ('basic', 'rules', 'outline', 'style')),
  parent_id TEXT REFERENCES world_settings(id) ON DELETE CASCADE,
  title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS character_state_history (
  id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL, chapter_number INTEGER NOT NULL DEFAULT 0,
  field TEXT NOT NULL, before_value TEXT NOT NULL DEFAULT '', after_value TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entity_state_history (
  id TEXT PRIMARY KEY, entity_id TEXT NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL, chapter_number INTEGER NOT NULL DEFAULT 0,
  field TEXT NOT NULL, before_value TEXT NOT NULL DEFAULT '', after_value TEXT NOT NULL DEFAULT '',
  evidence TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL, chapter_number INTEGER NOT NULL DEFAULT 0,
  event_type TEXT NOT NULL DEFAULT 'story_event', subject_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', story_time TEXT NOT NULL DEFAULT '',
  canon_status TEXT NOT NULL DEFAULT 'confirmed', payload_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge_changes (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  character_id TEXT REFERENCES characters(id) ON DELETE SET NULL, character_name TEXT NOT NULL,
  fact TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', certainty TEXT NOT NULL DEFAULT 'confirmed',
  chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL, chapter_number INTEGER NOT NULL DEFAULT 0,
  canon_status TEXT NOT NULL DEFAULT 'confirmed', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS foreshadowings (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', introduced_chapter INTEGER NOT NULL DEFAULT 0,
  planned_payoff TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open',
  updated_chapter INTEGER, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memory_proposals (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL,
  reviewed_at TEXT, body_fingerprint TEXT, is_demo INTEGER NOT NULL DEFAULT 0
);
CREATE VIRTUAL TABLE IF NOT EXISTS chapter_fts USING fts5(
  chapter_id UNINDEXED, project_id UNINDEXED, title, outline, body, summary, tokenize='trigram'
);
CREATE INDEX IF NOT EXISTS idx_chapters_project_number ON chapters(project_id, number);
CREATE INDEX IF NOT EXISTS idx_knowledge_project_chapter ON knowledge_changes(project_id, chapter_number);
CREATE INDEX IF NOT EXISTS idx_character_history_chapter ON character_state_history(character_id, chapter_number);
CREATE INDEX IF NOT EXISTS idx_entity_history_chapter ON entity_state_history(entity_id, chapter_number);
CREATE INDEX IF NOT EXISTS idx_entities_project ON entities(project_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_world_settings_project ON world_settings(project_id, category, sort_order);
CREATE INDEX IF NOT EXISTS idx_events_project_chapter ON events(project_id, chapter_number);
CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
CREATE INDEX IF NOT EXISTS idx_proposals_project_status ON memory_proposals(project_id, status);
CREATE TABLE IF NOT EXISTS project_methodology_overrides (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  method_id TEXT NOT NULL, title TEXT, content TEXT,
  enabled_override INTEGER CHECK (enabled_override IN (0, 1)),
  PRIMARY KEY (project_id, method_id)
);
CREATE TABLE IF NOT EXISTS methodologies (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL DEFAULT '',
  genres_json TEXT NOT NULL DEFAULT '[]', summary TEXT NOT NULL DEFAULT '',
  source_note TEXT NOT NULL DEFAULT '', content TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1, is_builtin INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_proposals_approved_body
ON memory_proposals(project_id, chapter_id)
WHERE status='approved' AND body_fingerprint IS NOT NULL;
CREATE TABLE IF NOT EXISTS prompt_templates (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  builtin_key TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  output_mode TEXT NOT NULL DEFAULT 'text' CHECK (output_mode IN ('text', 'json')),
  blocks_json TEXT NOT NULL DEFAULT '[]',
  schema_json TEXT,
  title_field_key TEXT,
  output_instruction TEXT NOT NULL DEFAULT '',
  default_backfill_json TEXT NOT NULL DEFAULT '{"mode":"none"}',
  json_target TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prompt_templates_project
  ON prompt_templates(project_id, sort_order);
CREATE UNIQUE INDEX IF NOT EXISTS idx_prompt_templates_project_builtin
  ON prompt_templates(project_id, builtin_key) WHERE builtin_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS project_workbench_meta (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  templates_seeded_at TEXT NOT NULL
);
`

const globalForDb = globalThis as typeof globalThis & { __novelStudioDb?: DatabaseSync }
export const db = globalForDb.__novelStudioDb ?? new DatabaseSync(DB_PATH)
globalForDb.__novelStudioDb = db

db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 30000;')
db.exec(SCHEMA)

function ensureColumn(table: string, column: string, definition: string) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
    if (!columns.some(item => item.name === column)) db.exec(`ALTER TABLE ${table}
        ADD COLUMN ${column} ${definition}`)
}

ensureColumn('projects', 'is_demo', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('memory_proposals', 'body_fingerprint', 'TEXT')
ensureColumn('memory_proposals', 'is_demo', 'INTEGER NOT NULL DEFAULT 0')
ensureColumn('memory_proposals', 'applied_snapshot_json', 'TEXT')
ensureColumn('foreshadowings', 'updated_chapter', 'INTEGER')
ensureColumn('prompt_templates', 'json_target', 'TEXT')

function seedWorldSettingsFromLegacyFields() {
    const legacyColumns: Array<[WorldSettingCategory, string]> = [
        ['basic', 'premise'],
        ['rules', 'world_bible'],
        ['outline', 'story_outline'],
        ['style', 'style_guide'],
    ]
    const projects = db.prepare('SELECT id, premise, world_bible, story_outline, style_guide FROM projects').all() as Array<Record<string, any>>
    for (const project of projects) {
        const projectId = String(project.id)
        const existing = db.prepare('SELECT COUNT(*) AS n FROM world_settings WHERE project_id=?').get(projectId) as { n: number }
        if (existing.n > 0) continue
        const timestamp = new Date().toISOString()
        const insertNode = (category: WorldSettingCategory, node: WorldSettingSeedNode, parentId: string | null, sortOrder: number) => {
            const id = `ws_${randomUUID().replaceAll('-', '').slice(0, 12)}`
            db.prepare('INSERT INTO world_settings(id,project_id,category,parent_id,title,content,sort_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
                .run(id, projectId, category, parentId, node.title, node.content, sortOrder, timestamp, timestamp)
            node.children.forEach((child, index) => insertNode(category, child, id, index))
        }
        db.exec('BEGIN IMMEDIATE')
        try {
            for (const [category, column] of legacyColumns) {
                const text = String(project[column] || '')
                if (!text.trim()) continue
                markdownToWorldSettingForest(category, text).forEach((node, index) => insertNode(category, node, null, index))
            }
            db.exec('COMMIT')
        } catch (error) {
            db.exec('ROLLBACK')
            throw error
        }
    }
}

seedWorldSettingsFromLegacyFields()

export type SqlRow = Record<string, any>

export function all<T extends SqlRow = SqlRow>(sql: string, ...params: any[]): T[] {
    return db.prepare(sql).all(...params) as T[]
}

export function one<T extends SqlRow = SqlRow>(sql: string, ...params: any[]): T | undefined {
    return db.prepare(sql).get(...params) as T | undefined
}

export function run(sql: string, ...params: any[]) {
    return db.prepare(sql).run(...params)
}

export function transaction<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE')
    try {
        const value = fn()
        db.exec('COMMIT')
        return value
    } catch (error) {
        db.exec('ROLLBACK')
        throw error
    }
}
