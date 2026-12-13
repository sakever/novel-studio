# Novel Studio · Agent Notes

本地优先的长篇小说创作工作台。当前实现为 **Next.js App Router + TypeScript + Node 内置 SQLite + Markdown**，不再使用独立 FastAPI/Vite 服务。

## 开发

```bash
npm install
cp .env.example .env # 首次使用时复制，并填写模型中转站配置
npm run dev
```

- Node.js 22.5+（内置 `node:sqlite`）
- Web：`http://127.0.0.1:3000`
- API 健康状态：`/api/health`
- TypeScript：`npm run typecheck`
- 构建：`npm run build`

## 架构约束

- 页面与组件位于 `src/app`、`src/components`；现有工作台主体是 `src/App.tsx`。
- API 使用 `src/app/api/[...path]/route.ts` 的同源 Route Handler。
- SQLite 数据库、业务流程、上下文组装与 LLM Adapter 位于 `src/lib/server/`，只能由服务端导入。
- API Key 只允许从服务端环境变量读取，禁止使用 `NEXT_PUBLIC_` 前缀。
- 数据库默认路径为 `data/novel_studio.sqlite3`；Markdown 镜像在 `data/projects/`。
- 记忆提案只有在作者批准后才能写入正式事实库；保持正文 fingerprint 检查和事务保护。
- 章节保存需保留 `expected_revision` 乐观并发检查；正文生成需保留 SSE 流和 AbortSignal 停止能力。
- 维护 API 路径时同步检查 `src/lib/api.ts` 的调用点。

## 产品原则

- 本地优先，避免无必要云端依赖。
- 模型推断不能静默变成事实；不确定内容写入提案并由作者审核。
- 设定、历史事件、人物知识和伏笔分层保存。
- 先保障长篇一致性、数据可追溯与可恢复，再引入更复杂的检索和自动化。
