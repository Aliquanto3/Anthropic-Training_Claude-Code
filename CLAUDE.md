# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project: UIGen

AI-powered React component generator with live preview. The model writes JSX into a virtual file system (no files hit disk), and the browser transpiles+previews them inside an iframe.

## Commands

- `npm run setup` — install deps, generate Prisma client, run migrations. Run this once after cloning.
- `npm run dev` — start Next.js dev server with Turbopack on port 3000.
- `npm run dev:daemon` — same, but backgrounded with logs streamed to `logs.txt` (useful when you need to keep a server running while making edits).
- `npm run build` / `npm run start` — production build/serve.
- `npm run lint` — Next.js lint.
- `npm run test` — Vitest (jsdom environment). Run a single test file: `npx vitest run src/lib/__tests__/file-system.test.ts`. Watch a single test by name: `npx vitest -t "creates a file"`.
- `npm run db:reset` — wipes and re-migrates the SQLite DB (`prisma/dev.db`).

All `next`-running scripts inject `NODE_OPTIONS=--require ./node-compat.cjs` via `cross-env`. That shim deletes `globalThis.localStorage` / `sessionStorage` on the server to fix Node 25's experimental Web Storage breaking SSR guards. Don't remove it.

## Architecture

### The virtual file system is the source of truth

`src/lib/file-system.ts` (`VirtualFileSystem`) holds all generated project files in memory — there is no real filesystem write. It exists in two places that must stay synchronized:

1. **Server**: a fresh `VirtualFileSystem` is built per request in `src/app/api/chat/route.ts` from the serialized `files` payload, and the AI's tool calls mutate it there before being persisted to `Project.data` (JSON) in SQLite.
2. **Client**: `FileSystemProvider` (`src/lib/contexts/file-system-context.tsx`) wraps a single `VirtualFileSystem` instance and re-runs the editor's tool calls locally via `handleToolCall` so the file tree, editor, and preview update as the stream arrives.

When the AI emits a `str_replace_editor` or `file_manager` tool call, both server and client apply it independently to their own copy of the FS. If you add a new tool, you must update **both** the server tool definition (`src/lib/tools/`) and the client `handleToolCall` switch — otherwise UI and persistence diverge.

### Chat → tools → preview pipeline

- `src/app/api/chat/route.ts` is the streaming endpoint. It prepends `generationPrompt` (`src/lib/prompts/generation.tsx`) as a cached system message, picks a model via `getLanguageModel()`, and exposes two tools: `str_replace_editor` and `file_manager`. `maxSteps` is dropped to 4 for the mock provider to avoid runaway loops.
- `src/lib/provider.ts` returns the real Anthropic model (`claude-haiku-4-5`) when `ANTHROPIC_API_KEY` is set, otherwise a hand-rolled `MockLanguageModel` that emits a deterministic counter/form/card scaffold. **The app must work without an API key** — keep the mock branch viable when changing the streaming/tool-call contract.
- `src/lib/transform/jsx-transformer.ts` runs `@babel/standalone` in the browser to compile JSX/TS, builds an import map, and produces the HTML loaded into `PreviewFrame`'s iframe. Missing imports are stubbed with placeholder modules so partial code still renders.
- The generation prompt mandates `/App.jsx` as the entrypoint and `@/` import alias. The preview falls back through `/App.jsx`, `/App.tsx`, `/index.jsx`, `/index.tsx`, `/src/App.*` if the entry isn't found.

### Auth & projects

- JWT sessions in an `auth-token` httpOnly cookie, signed via `jose` with `JWT_SECRET` (defaults to `"development-secret-key"` — override in production). `src/lib/auth.ts` is `server-only`.
- `src/middleware.ts` gates `/api/projects` and `/api/filesystem` (those API routes don't currently exist — the gate is forward-looking).
- Anonymous users work entirely in `sessionStorage` via `src/lib/anon-work-tracker.ts`. On sign-up/sign-in, `HeaderActions` reads that data and creates a real `Project` from it. Don't break this handoff.
- `/` (`src/app/page.tsx`) auto-redirects authenticated users to their most recent project (creating one if none exist). Anonymous users get the editor with no `projectId`, so chat responses are not persisted.

### Prisma

- The database schema is defined in @prisma/schema.prisma. Reference it any time you need to understand the structure of data stored in the database.
- SQLite at `prisma/dev.db`. Schema: `User` 1—N `Project`. `Project.messages` and `Project.data` are JSON-serialized strings, not relational.
- The Prisma client is generated to `src/generated/prisma` (non-default location — `import { prisma } from "@/lib/prisma"` is the only sanctioned access path).

### Path alias

`@/*` → `src/*` (configured in both `tsconfig.json` and `vitest.config.mts` via `vite-tsconfig-paths`). Use it for all internal imports.
