# Novel Studio

本地优先的长篇小说创作工作台。当前版本使用 **Next.js App Router 一体化架构**，不再需要单独启动 Python / FastAPI 服务。

- 前端：Next.js + React + TypeScript + Tailwind CSS + shadcn/ui 风格组件。
- 服务端：Next.js Route Handlers（Node.js Runtime）。
- 数据：Node 内置 `node:sqlite` + SQLite FTS5，Markdown 作为可读镜像。
- 模型：OpenAI-compatible Chat Completions，中转站 Base URL、API Key 和模型 ID 均由服务端读取。

本项目以单机本地使用为目标，不包含用户账号、多租户或云端同步。长篇语义检索和自动化回归测试仍属于后续工作。

## 1. 运行要求

- Node.js **22.5 或更高版本**（使用 Node 内置 `node:sqlite`）。
- npm 10 或更高版本（随较新 Node.js 一般已包含）。
- 首次安装依赖时需要网络连接。

不再需要 Python、FastAPI、Uvicorn 或独立后端端口。

## 2. 启动

### Windows

1. 安装 Node.js 22.5+。
2. 在项目根目录双击 `start.bat`，脚本会安装依赖并启动 Next.js。
3. 浏览器打开 `http://127.0.0.1:3000`。

### macOS / Linux

```bash
chmod +x start.sh
./start.sh
```

也可以手动启动：

```bash
npm install
cp .env.example .env  # 首次运行时创建配置文件
npm run dev
```

生产构建：

```bash
npm run build
npm run start
```

## 3. 配置模型中转站

编辑项目根目录 `.env`：

```env
LLM_BASE_URL=https://your-proxy.example/v1
LLM_API_KEY=你的中转站Key
LLM_MODEL=中转站提供的模型ID
LLM_API_FORMAT=openai-chat-completions

LLM_TEMPERATURE=0.85
LLM_MAX_OUTPUT_TOKENS=24000
LLM_TIMEOUT_SECONDS=180
LLM_MAX_RETRIES=1
```

`LLM_BASE_URL` 通常填写到 `/v1`，不要自行追加 `/chat/completions`。代码会自动补齐 Chat Completions 路径，也支持直接填完整路径。模型 ID 会原样传递给中转站。

如果 Base URL、Key 或模型 ID 任一项未配置，工作台会进入演示模式。演示输出是体验流程用的占位结果，不是真实模型生成。

**安全边界：** `.env` 只由 Next.js 服务端读取；浏览器不会接触 API Key。生成、审稿和记忆提取时，相关上下文和章节正文会发送给你配置的模型中转站，请自行确认中转站的数据处理与保留政策。

## 4. 当前功能

- 小说项目创建和管理：题材、平台、简介、目标字数、世界观、全书大纲和文风。
- 章节创作闭环：新建章节 → 生成/编辑章纲 → 流式生成正文 → 审查 → 提取记忆 → 作者批准。
- OpenAI-compatible 模型接入：自定义 Base URL、API Key、模型 ID、温度、输出上限、超时和重试。
- 本地结构化记忆：人物、物品/地点/势力等实体、事件账本、人物知识边界、伏笔、章节摘要、状态历史。
- 人物与实体手工建档；状态编辑会写入状态历史。
- 动态上下文：全局设定、文风、题材方法论、最近 10 章摘要、最近 2 章正文、人物/实体状态、事件、知识边界、伏笔，以及去重后的章节/已批准记忆关键词检索证据。
- 本地关键词检索：工作台可检索章节与已批准的事件、人物知识、伏笔、人物和实体档案，按相关性排序并显示命中摘录与来源。
- 方法论知识库：通用章节工程、场景写作、情绪节奏、人物动机和题材方法包，可新建、编辑、删除并启用/停用。
- 人工事实治理：模型只生成待审批记忆提案；作者批准后才正式更新事实库。
- SQLite + Markdown 本地存储，可直接用 IDE 查看和备份。

## 5. 创作闭环

1. 创建小说项目，先填写题材、故事简介和目标字数；也可打开示例项目体验流程。
2. 在「世界观设定」补充已确定的规则、全书大纲和文风。未知设定先留空。
3. 在「写作方法库」新建、编辑或启停会注入生成上下文的方法包。
4. 创建章节，手写章纲或让模型生成；章纲先进入预览，确认后再采用。
5. 根据章纲生成正文。正文边生成边显示，可停止；采用前不会覆盖原稿。
6. 审查正文，查看规则提示和模型审稿结果。
7. 提取记忆，检查摘要、事件、人物变化、实体变化、人物知识和伏笔。
8. 批准记忆提案后，相关事实正式入库；批准后正文锁定，标题和章纲仍可修改。
9. 继续写下一章。也可以丢弃不合适的提案后重新提取。

快捷键：工作台内 **Ctrl+S** 保存当前章，**Ctrl+Enter** 采用生成预览，**Esc** 关闭弹窗。保存冲突（409）时会提示载入最新版本或复制本地内容。

## 6. 架构与 API

```text
浏览器
  └─ Next.js App Router
       ├─ React 工作台（src/App.tsx、src/components/）
       └─ /api/*（Route Handlers，Node.js Runtime）
            ├─ SQLite / FTS5
            ├─ Markdown 文件镜像
            └─ OpenAI-compatible LLM Adapter
```

当前 API 保留原前端调用约定，全部使用同源 `/api/*`：

- `GET /api/health`：运行状态与模型配置状态（不会返回 Key）。
- `POST /api/llm/test`：测试模型中转站连通性，会发起一次短模型请求。
- `/api/projects/*`：项目、章节、人物、实体、记忆、搜索和方法论操作。
- `POST /api/projects/:projectId/chapters/:chapterId/generate-draft-stream`：SSE 正文流。

不再提供 FastAPI `/docs`。Next.js 页面和 API 由同一个进程提供，开发模式运行在 `3000` 端口。

## 7. 数据目录

默认位于项目根目录 `data/`，也可通过 `NOVEL_STUDIO_DATA_DIR` 指定其他本地目录：

```text
data/
├── novel_studio.sqlite3
└── projects/
    └── <project-id>/
        ├── project.json
        ├── world.md
        ├── style.md
        ├── outline.md
        ├── chapters/
        └── memory/
            ├── summaries/
            └── proposals/
```

现有 SQLite 文件和 Markdown 项目目录沿用原路径，不需要导出再导入。建议单独备份 `data/` 和 `.env`：小说数据需备份；API Key 不要进入 Git 或随小说项目分享。

## 8. 迁移说明与已知限制

- 原 `backend/` FastAPI 代码已迁移到 `src/lib/server/`，由 Next.js Route Handlers 调用；不再需要独立 Python 服务。
- 原 Vite 入口已迁移为 `src/app/page.tsx` 与 `src/app/layout.tsx`；工作台组件基本沿用。
- SQLite 通过 Node 22 内置 `node:sqlite` 访问，因此运行环境必须使用 Node 22.5+。Node 版本较新时可能显示 `node:sqlite` 实验性提示，这是 Node 自身的提示。
- 关键词检索以 SQLite FTS5 / LIKE 召回并结合服务端词法评分，不是向量语义检索。
- 长篇自动化回归测试、向量检索、Hybrid Retrieval 和模型重排仍未实现。
- 本项目目前面向单用户单机使用；不要直接将无账号隔离的本地实例暴露到公网。
- 模型接口依赖你配置的中转站，尚不能保证所有 OpenAI-compatible 服务的流式格式完全一致；接入新中转站后需实际测试。

## 9. 项目结构

```text
src/
├── app/                  # Next.js 页面、布局和 API Route Handler
├── components/           # 工作台、shadcn/ui 风格组件
├── hooks/                # 前端交互 Hooks
├── lib/                  # 前端 API、类型、工具函数
│   └── server/           # SQLite、上下文组装、LLM 和业务服务
└── App.tsx               # 原工作台主体
knowledge/                # 方法论知识库及索引
skills/                   # 小说创作 Skill
docs/                    # 架构、设计决策与路线图文档
examples/                 # 示例资料
templates/                # 小说、人物、实体、章节和事件模板
data/                     # 本地 SQLite 与 Markdown 数据
```
