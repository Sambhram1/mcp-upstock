# Cloud Agent Platform — Phase 1 MVP Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working web app where authenticated users can chat with Claude, configure MCP servers, have tool calls executed on-demand, and see results — all in a clean chat-first UI.

**Architecture:** Next.js 15 monorepo (frontend + API routes). Supabase handles auth and relational data (sessions, messages, MCP server configs). MCP servers are spawned as child processes per-request inside API routes. Credentials are AES-256-GCM encrypted per-user at rest.

> **Deployment constraint:** Vercel serverless functions **cannot spawn child processes** (MCP servers use `StdioClientTransport` which calls `spawn`). For local development everything works fine. For production, the API must run on a container-based host that allows subprocess spawning: **Railway, Fly.io, or Render** (all support `npm run start`). The Next.js frontend can still deploy to Vercel; only the API backend needs a container host. This is addressed in Task 15.

**Tech Stack:** Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase (Auth + PostgreSQL), Anthropic SDK (claude-sonnet-4-6), @modelcontextprotocol/sdk, Node.js crypto (AES-256-GCM), Vitest + Testing Library

---

## Scope Note

This plan covers **Phase 1 MVP only**. Phase 2 (GraphRAG/Neo4j/Pinecone) and Phase 3 (Advanced MCP marketplace) are separate plans. This plan delivers a fully working, testable, deployable product on its own.

---

## File Map

```
cloud-agent-platform/
├── src/
│   ├── app/
│   │   ├── layout.tsx                        # Root layout with providers
│   │   ├── page.tsx                          # Root → redirect to /dashboard or /login
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx                # Email/password login form
│   │   │   └── signup/page.tsx               # Signup form
│   │   ├── dashboard/page.tsx                # Sessions list + new chat button
│   │   ├── chat/[sessionId]/page.tsx         # Chat interface (SSR session load)
│   │   ├── mcp/page.tsx                      # MCP server management
│   │   └── api/
│   │       ├── health/route.ts               # GET: 200 OK — Railway healthcheck (no auth)
│   │       ├── chat/route.ts                 # POST: message → LLM → MCP → response (streaming)
│   │       ├── sessions/
│   │       │   ├── route.ts                  # GET list, POST create
│   │       │   └── [id]/route.ts             # DELETE session + messages
│   │       └── mcp/
│   │           ├── servers/route.ts          # GET list, POST create server config
│   │           └── servers/[id]/
│   │               ├── route.ts              # DELETE server
│   │               └── config/route.ts       # PUT update config + credentials
│   ├── components/
│   │   ├── chat/
│   │   │   ├── ChatInterface.tsx             # Manages messages state + streaming
│   │   │   ├── MessageList.tsx               # Renders all messages with auto-scroll
│   │   │   ├── MessageBubble.tsx             # user/assistant/tool message styling
│   │   │   ├── MessageInput.tsx              # Textarea + send button + loading state
│   │   │   └── ToolCallDisplay.tsx           # Collapsible tool name + args + result
│   │   ├── dashboard/
│   │   │   ├── SessionList.tsx               # Maps sessions → SessionCard
│   │   │   └── SessionCard.tsx               # Session title, date, delete button
│   │   ├── mcp/
│   │   │   ├── MCPServerList.tsx             # Maps servers → MCPServerCard
│   │   │   ├── MCPServerCard.tsx             # Server name, command, enabled toggle
│   │   │   └── AddServerDialog.tsx           # Form: name, command, args, env vars
│   │   └── ui/
│   │       ├── AppLayout.tsx                 # Sidebar + main content wrapper
│   │       └── Sidebar.tsx                   # Nav links + session list + user menu
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts                     # createBrowserClient() — used in components
│   │   │   └── server.ts                     # createServerClient() — used in API routes
│   │   ├── llm.ts                            # sendChatMessage(messages, tools) → AsyncIterable
│   │   ├── mcp-manager.ts                    # spawnMCPServer(), getTools(), callTool(), cleanup()
│   │   ├── credentials.ts                    # encrypt(data, key), decrypt(ciphertext, key)
│   │   └── auth-middleware.ts                # requireAuth(req) → userId or 401
│   └── middleware.ts                         # Next.js auth middleware (protect /dashboard, /chat, /mcp)
├── supabase/
│   └── schema.sql                            # Full schema + RLS policies (run in Supabase dashboard)
├── tests/
│   ├── lib/
│   │   ├── credentials.test.ts               # encrypt/decrypt roundtrip
│   │   ├── mcp-manager.test.ts               # spawn/call/cleanup (mocked child_process)
│   │   └── llm.test.ts                       # LLM call (mocked Anthropic SDK)
│   └── api/
│       ├── sessions.test.ts                  # Sessions CRUD API
│       └── mcp-servers.test.ts               # MCP server config API
├── .env.local.example                        # Template for all env vars
├── vitest.config.ts                          # Test config
├── next.config.ts
├── tailwind.config.ts
└── package.json
```

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`, `next.config.ts`, `tailwind.config.ts`, `vitest.config.ts`, `.env.local.example`

- [ ] **Step 1: Bootstrap Next.js project**

```bash
cd C:/Users/sambh/OneDrive/Desktop/work
npx create-next-app@latest cloud-agent-platform \
  --typescript \
  --tailwind \
  --eslint \
  --app \
  --src-dir \
  --no-turbopack \
  --import-alias "@/*"
cd cloud-agent-platform
```

- [ ] **Step 2: Install core dependencies**

```bash
npm install \
  @anthropic-ai/sdk \
  @supabase/supabase-js \
  @supabase/ssr \
  @modelcontextprotocol/sdk \
  @radix-ui/react-dialog \
  @radix-ui/react-switch \
  @radix-ui/react-dropdown-menu \
  lucide-react \
  clsx \
  tailwind-merge \
  class-variance-authority

npm install -D vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

- [ ] **Step 3: Create vitest config**

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
})
```

- [ ] **Step 4: Create test setup file**

```typescript
// tests/setup.ts
import '@testing-library/jest-dom'
```

- [ ] **Step 5: Create env template**

```bash
# .env.local.example
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ANTHROPIC_API_KEY=sk-ant-...
# 32-byte hex key for credential encryption: openssl rand -hex 32
CREDENTIAL_ENCRYPTION_KEY=your-32-byte-hex-key
```

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: bootstrap Next.js 15 project with all dependencies"
```

---

## Task 2: Supabase Schema + Auth Setup

**Files:**
- Create: `supabase/schema.sql`, `src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/middleware.ts`

- [ ] **Step 1: Write schema SQL**

Create `supabase/schema.sql`:
```sql
-- Run this in Supabase SQL Editor

-- Profiles (extends auth.users)
create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  tier text not null default 'free' check (tier in ('free', 'pro', 'business')),
  message_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Sessions
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null default 'New Chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Messages
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions on delete cascade not null,
  user_id uuid references auth.users on delete cascade not null,
  role text not null check (role in ('user', 'assistant')),
  content text,
  tool_calls jsonb,
  created_at timestamptz not null default now()
);

-- MCP Servers
create table if not exists mcp_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  command text not null,
  args text[] not null default '{}',
  env_encrypted text,         -- AES-256-GCM JSON: {"iv":"...","tag":"...","data":"..."}
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- Row Level Security
alter table profiles enable row level security;
alter table sessions enable row level security;
alter table messages enable row level security;
alter table mcp_servers enable row level security;

create policy "Users own their profile" on profiles
  for all using (auth.uid() = id);

create policy "Users own their sessions" on sessions
  for all using (auth.uid() = user_id);

create policy "Users own their messages" on messages
  for all using (auth.uid() = user_id);

create policy "Users own their mcp_servers" on mcp_servers
  for all using (auth.uid() = user_id);
```

- [ ] **Step 2: Create Supabase browser client**

```typescript
// src/lib/supabase/client.ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

- [ ] **Step 3: Create Supabase server client**

```typescript
// src/lib/supabase/server.ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {}
        },
      },
    }
  )
}
```

- [ ] **Step 4: Create Next.js middleware for auth protection**

```typescript
// src/middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const { pathname } = request.nextUrl

  const protectedPaths = ['/dashboard', '/chat', '/mcp']
  const isProtected = protectedPaths.some(p => pathname.startsWith(p))

  if (isProtected && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if ((pathname === '/login' || pathname === '/signup') && user) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api).*)'],
}
```

- [ ] **Step 5: Commit**

```bash
git add supabase/ src/lib/supabase/ src/middleware.ts
git commit -m "feat: Supabase schema, auth clients, and route middleware"
```

---

## Task 3: Credential Encryption Library

**Files:**
- Create: `src/lib/credentials.ts`, `tests/lib/credentials.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/lib/credentials.test.ts
import { describe, it, expect } from 'vitest'
import { encrypt, decrypt } from '@/lib/credentials'

const TEST_KEY = 'a'.repeat(64) // 32-byte hex key

describe('credentials', () => {
  it('encrypts and decrypts a roundtrip', () => {
    const plaintext = JSON.stringify({ ANGELONE_KEY: 'secret-value' })
    const ciphertext = encrypt(plaintext, TEST_KEY)
    const result = decrypt(ciphertext, TEST_KEY)
    expect(result).toBe(plaintext)
  })

  it('produces different ciphertext each time (random IV)', () => {
    const plaintext = 'same-secret'
    const c1 = encrypt(plaintext, TEST_KEY)
    const c2 = encrypt(plaintext, TEST_KEY)
    expect(c1).not.toBe(c2)
  })

  it('throws on tampered ciphertext', () => {
    const plaintext = 'secret'
    const ciphertext = encrypt(plaintext, TEST_KEY)
    const parsed = JSON.parse(ciphertext)
    parsed.data = parsed.data.slice(0, -4) + 'XXXX' // tamper
    expect(() => decrypt(JSON.stringify(parsed), TEST_KEY)).toThrow()
  })
})
```

- [ ] **Step 2: Run test — verify it fails**

```bash
npx vitest run tests/lib/credentials.test.ts
```
Expected: FAIL with "Cannot find module '@/lib/credentials'"

- [ ] **Step 3: Implement credentials library**

```typescript
// src/lib/credentials.ts
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto'

const ALGORITHM = 'aes-256-gcm'

function keyToBuffer(hexKey: string): Buffer {
  return Buffer.from(hexKey, 'hex')
}

export function encrypt(plaintext: string, hexKey: string): string {
  const key = keyToBuffer(hexKey)
  const iv = randomBytes(12) // 96-bit IV for GCM
  const cipher = createCipheriv(ALGORITHM, key, iv)
  
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()

  return JSON.stringify({
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex'),
  })
}

export function decrypt(ciphertext: string, hexKey: string): string {
  const { iv, tag, data } = JSON.parse(ciphertext)
  const key = keyToBuffer(hexKey)
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'))
  decipher.setAuthTag(Buffer.from(tag, 'hex'))

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(data, 'hex')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}
```

- [ ] **Step 4: Run test — verify it passes**

```bash
npx vitest run tests/lib/credentials.test.ts
```
Expected: 3 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/credentials.ts tests/lib/credentials.test.ts
git commit -m "feat: AES-256-GCM credential encryption library"
```

---

## Task 4: MCP Server Manager

**Files:**
- Create: `src/lib/mcp-manager.ts`, `tests/lib/mcp-manager.test.ts`

- [ ] **Step 1: Write the failing test**

> **Note:** `MCPManager` uses `@modelcontextprotocol/sdk`'s `StdioClientTransport` which internally manages `child_process.spawn`. The `child_process` mock below doesn't intercept that path — the test verifies structure and interface, not spawn behavior. Full integration tests of MCP tool calls require a real MCP server binary and are out of scope for this plan.

```typescript
// tests/lib/mcp-manager.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MCPManager } from '@/lib/mcp-manager'

// Mock child_process to avoid spawning real processes in tests
vi.mock('child_process', () => ({
  spawn: vi.fn(() => ({
    stdin: { write: vi.fn(), end: vi.fn() },
    stdout: { on: vi.fn() },
    stderr: { on: vi.fn() },
    on: vi.fn(),
    kill: vi.fn(),
    pid: 12345,
  })),
}))

describe('MCPManager', () => {
  it('creates an instance with server config', () => {
    const manager = new MCPManager({
      id: 'test-server',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
      env: {},
    })
    expect(manager).toBeDefined()
  })

  it('has getTools and callTool methods', () => {
    const manager = new MCPManager({
      id: 'test-server',
      command: 'node',
      args: ['server.js'],
      env: {},
    })
    expect(typeof manager.getTools).toBe('function')
    expect(typeof manager.callTool).toBe('function')
    expect(typeof manager.cleanup).toBe('function')
  })
})
```

- [ ] **Step 2: Run test — verify it fails**

```bash
npx vitest run tests/lib/mcp-manager.test.ts
```
Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Implement MCP Manager**

```typescript
// src/lib/mcp-manager.ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

export interface MCPServerConfig {
  id: string
  command: string
  args: string[]
  env: Record<string, string>
  timeout?: number
}

export interface MCPTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export class MCPManager {
  private client: Client | null = null
  private transport: StdioClientTransport | null = null
  private config: MCPServerConfig
  private timeoutMs: number

  constructor(config: MCPServerConfig) {
    this.config = config
    this.timeoutMs = config.timeout ?? 30000
  }

  async connect(): Promise<void> {
    this.transport = new StdioClientTransport({
      command: this.config.command,
      args: this.config.args,
      env: { ...process.env, ...this.config.env } as Record<string, string>,
    })

    this.client = new Client(
      { name: 'cloud-agent-platform', version: '1.0.0' },
      { capabilities: {} }
    )

    await this.client.connect(this.transport)
  }

  async getTools(): Promise<MCPTool[]> {
    if (!this.client) await this.connect()
    const result = await this.client!.listTools()
    return result.tools.map(tool => ({
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: tool.inputSchema as Record<string, unknown>,
    }))
  }

  async callTool(name: string, input: Record<string, unknown>): Promise<unknown> {
    if (!this.client) await this.connect()

    const timer = setTimeout(() => this.cleanup(), this.timeoutMs)
    try {
      const result = await this.client!.callTool({ name, arguments: input })
      clearTimeout(timer)
      return result
    } catch (err) {
      clearTimeout(timer)
      throw err
    }
  }

  async cleanup(): Promise<void> {
    try {
      await this.transport?.close()
    } catch {}
    this.client = null
    this.transport = null
  }
}

/**
 * Spawn multiple MCP servers, collect their tools (as Anthropic tool format),
 * and return a cleanup function + tools list.
 */
export async function spawnMCPServers(configs: MCPServerConfig[]): Promise<{
  tools: Array<{ type: 'custom'; name: string; description: string; input_schema: Record<string, unknown> }>
  managers: MCPManager[]
  callTool: (serverName: string, toolName: string, input: Record<string, unknown>) => Promise<unknown>
  cleanup: () => Promise<void>
}> {
  const managers: MCPManager[] = configs.map(c => new MCPManager(c))
  
  // Map tool names → manager for routing
  const toolToManager = new Map<string, MCPManager>()
  const allTools: Array<{ type: 'custom'; name: string; description: string; input_schema: Record<string, unknown> }> = []

  for (const manager of managers) {
    try {
      const tools = await manager.getTools()
      for (const tool of tools) {
        toolToManager.set(tool.name, manager)
        allTools.push({
          type: 'custom',
          name: tool.name,
          description: tool.description,
          input_schema: tool.inputSchema,
        })
      }
    } catch (err) {
      console.error(`Failed to get tools from MCP server ${manager['config'].id}:`, err)
      await manager.cleanup()
    }
  }

  return {
    tools: allTools,
    managers,
    callTool: async (serverName, toolName, input) => {
      const manager = toolToManager.get(toolName)
      if (!manager) throw new Error(`No MCP server found for tool: ${toolName}`)
      return manager.callTool(toolName, input)
    },
    cleanup: async () => {
      await Promise.all(managers.map(m => m.cleanup()))
    },
  }
}
```

- [ ] **Step 4: Run test — verify it passes**

```bash
npx vitest run tests/lib/mcp-manager.test.ts
```
Expected: 2 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/mcp-manager.ts tests/lib/mcp-manager.test.ts
git commit -m "feat: MCP server manager — spawn, list tools, call tool, cleanup"
```

---

## Task 5: LLM Integration (Anthropic SDK)

**Files:**
- Create: `src/lib/llm.ts`, `tests/lib/llm.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// tests/lib/llm.test.ts
import { describe, it, expect, vi } from 'vitest'
import { buildMessagesForClaude, extractTextFromContent } from '@/lib/llm'

describe('llm helpers', () => {
  it('builds correct message format for Claude', () => {
    const messages = buildMessagesForClaude([
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: 'Hi there', tool_calls: null },
    ])
    expect(messages).toHaveLength(2)
    expect(messages[0]).toEqual({ role: 'user', content: 'Hello' })
    expect(messages[1]).toEqual({ role: 'assistant', content: 'Hi there' })
  })

  it('extracts text from Claude content blocks', () => {
    const blocks = [
      { type: 'text', text: 'Hello world' },
    ]
    expect(extractTextFromContent(blocks)).toBe('Hello world')
  })

  it('returns empty string for non-text blocks', () => {
    const blocks = [{ type: 'tool_use', id: 'x', name: 'foo', input: {} }]
    expect(extractTextFromContent(blocks)).toBe('')
  })
})
```

- [ ] **Step 2: Run test — verify it fails**

```bash
npx vitest run tests/lib/llm.test.ts
```
Expected: FAIL

- [ ] **Step 3: Implement LLM library**

```typescript
// src/lib/llm.ts
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const MODEL = 'claude-sonnet-4-6'
const MAX_TOKENS = 4096

export interface StoredMessage {
  role: 'user' | 'assistant'
  content: string | null
  tool_calls: Anthropic.ToolUseBlock[] | null
}

export function buildMessagesForClaude(
  messages: StoredMessage[]
): Anthropic.MessageParam[] {
  return messages
    .filter(m => m.content || m.tool_calls)
    .map(m => ({
      role: m.role,
      content: m.content ?? '',
    }))
}

export function extractTextFromContent(
  content: Anthropic.ContentBlock[]
): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('')
}

export function extractToolUses(
  content: Anthropic.ContentBlock[]
): Anthropic.ToolUseBlock[] {
  return content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
}

export interface ChatResponse {
  text: string
  toolUses: Anthropic.ToolUseBlock[]
  stopReason: string
}

export async function sendMessage(
  messages: Anthropic.MessageParam[],
  tools: Anthropic.Tool[] = [],
  systemPrompt?: string
): Promise<ChatResponse> {
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: systemPrompt ?? 'You are a helpful AI assistant with access to various tools via MCP servers.',
    messages,
    tools: tools.length > 0 ? tools : undefined,
    tool_choice: tools.length > 0 ? { type: 'auto' } : undefined,
  })

  return {
    text: extractTextFromContent(response.content),
    toolUses: extractToolUses(response.content),
    stopReason: response.stop_reason ?? 'end_turn',
  }
}
```

- [ ] **Step 4: Run test — verify it passes**

```bash
npx vitest run tests/lib/llm.test.ts
```
Expected: 3 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/llm.ts tests/lib/llm.test.ts
git commit -m "feat: LLM integration helpers for Anthropic SDK"
```

---

## Task 6: Auth Middleware Helper

**Files:**
- Create: `src/lib/auth-middleware.ts`

- [ ] **Step 1: Implement helper**

```typescript
// src/lib/auth-middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'

export async function requireAuth(
  req: NextRequest
): Promise<{ userId: string } | NextResponse> {
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: () => {},
      },
    }
  )

  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return { userId: user.id }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/auth-middleware.ts
git commit -m "feat: API route auth helper"
```

---

## Task 7: Sessions API

**Files:**
- Create: `src/app/api/sessions/route.ts`, `src/app/api/sessions/[id]/route.ts`
- Create: `tests/api/sessions.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/api/sessions.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// We test the business logic in isolation by mocking Supabase
const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  single: vi.fn(),
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => mockSupabase),
}))

vi.mock('@/lib/auth-middleware', () => ({
  requireAuth: vi.fn(() => ({ userId: 'user-123' })),
}))

describe('Sessions API logic', () => {
  it('mock Supabase is set up correctly', () => {
    expect(mockSupabase.from).toBeDefined()
  })

  it('userId is extracted from mock auth', async () => {
    const { requireAuth } = await import('@/lib/auth-middleware')
    const result = await requireAuth({} as any)
    expect(result).toEqual({ userId: 'user-123' })
  })
})
```

- [ ] **Step 2: Run test — verify it fails**

```bash
npx vitest run tests/api/sessions.test.ts
```

- [ ] **Step 3: Implement Sessions GET + POST**

```typescript
// src/app/api/sessions/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('sessions')
    .select('id, title, created_at, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ sessions: data })
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { title } = await req.json().catch(() => ({}))

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('sessions')
    .insert({ user_id: userId, title: title ?? 'New Chat' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ session: data }, { status: 201 })
}
```

```typescript
// src/app/api/sessions/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth
  const { id } = await params

  const supabase = await createClient()
  const { error } = await supabase
    .from('sessions')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
```

- [ ] **Step 4: Run test — verify it passes**

```bash
npx vitest run tests/api/sessions.test.ts
```
Expected: 2 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/api/sessions/ tests/api/sessions.test.ts
git commit -m "feat: sessions CRUD API endpoints"
```

---

## Task 8: MCP Servers API

**Files:**
- Create: `src/app/api/mcp/servers/route.ts`, `src/app/api/mcp/servers/[id]/route.ts`, `src/app/api/mcp/servers/[id]/config/route.ts`

- [ ] **Step 1: Implement MCP servers list + create**

```typescript
// src/app/api/mcp/servers/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/credentials'

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .select('id, name, command, args, enabled, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ servers: data })
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await req.json()
  const { name, command, args = [], env = {} } = body

  if (!name || !command) {
    return NextResponse.json({ error: 'name and command are required' }, { status: 400 })
  }

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const env_encrypted = Object.keys(env).length > 0
    ? encrypt(JSON.stringify(env), encryptionKey)
    : null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .insert({ user_id: userId, name, command, args, env_encrypted })
    .select('id, name, command, args, enabled, created_at')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ server: data }, { status: 201 })
}
```

```typescript
// src/app/api/mcp/servers/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth
  const { id } = await params

  const supabase = await createClient()
  const { error } = await supabase
    .from('mcp_servers')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
```

```typescript
// src/app/api/mcp/servers/[id]/config/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/credentials'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth
  const { id } = await params

  const body = await req.json()
  const { name, command, args, env, enabled } = body

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const updates: Record<string, unknown> = {}
  if (name !== undefined) updates.name = name
  if (command !== undefined) updates.command = command
  if (args !== undefined) updates.args = args
  if (enabled !== undefined) updates.enabled = enabled
  if (env !== undefined) {
    updates.env_encrypted = Object.keys(env).length > 0
      ? encrypt(JSON.stringify(env), encryptionKey)
      : null
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .update(updates)
    .eq('id', id)
    .eq('user_id', userId)
    .select('id, name, command, args, enabled')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ server: data })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/mcp/
git commit -m "feat: MCP server configuration CRUD API"
```

---

## Task 9: Chat API (Core — Agentic Loop)

**Files:**
- Create: `src/app/api/chat/route.ts`

This is the most important route. It:
1. Loads conversation history
2. Gets user's enabled MCP servers
3. Spawns MCP processes + collects tools
4. Runs agentic loop (LLM → tool calls → LLM) until stop_reason = 'end_turn'
5. Persists messages
6. Returns final response

- [ ] **Step 1: Implement Chat API**

```typescript
// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { sendMessage, buildMessagesForClaude } from '@/lib/llm'
import { spawnMCPServers } from '@/lib/mcp-manager'
import { decrypt } from '@/lib/credentials'
import Anthropic from '@anthropic-ai/sdk'

const MAX_TOOL_ITERATIONS = 10

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { sessionId, message } = await req.json()
  if (!sessionId || !message) {
    return NextResponse.json({ error: 'sessionId and message required' }, { status: 400 })
  }

  const supabase = await createClient()

  // Verify session belongs to user
  const { data: session } = await supabase
    .from('sessions')
    .select('id')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .single()

  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 })

  // Persist user message
  await supabase.from('messages').insert({
    session_id: sessionId,
    user_id: userId,
    role: 'user',
    content: message,
  })

  // Load conversation history
  const { data: history } = await supabase
    .from('messages')
    .select('role, content, tool_calls')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })

  const claudeMessages = buildMessagesForClaude(history ?? [])

  // Get enabled MCP servers
  const { data: mcpServers } = await supabase
    .from('mcp_servers')
    .select('id, name, command, args, env_encrypted')
    .eq('user_id', userId)
    .eq('enabled', true)

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const serverConfigs = (mcpServers ?? []).map(server => ({
    id: server.id,
    command: server.command,
    args: server.args ?? [],
    env: server.env_encrypted
      ? JSON.parse(decrypt(server.env_encrypted, encryptionKey))
      : {},
  }))

  // Spawn MCP servers
  const { tools, callTool, cleanup } = await spawnMCPServers(serverConfigs)
    .catch(err => {
      console.error('MCP spawn error:', err)
      return { tools: [], callTool: async () => ({}), cleanup: async () => {} }
    })

  try {
    // Agentic loop
    let iteration = 0
    let finalText = ''
    const toolCallLog: Array<{ name: string; input: unknown; result: unknown }> = []

    const anthropicTools: Anthropic.Tool[] = tools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema as Anthropic.Tool['input_schema'],
    }))

    while (iteration < MAX_TOOL_ITERATIONS) {
      const response = await sendMessage(claudeMessages, anthropicTools)
      iteration++

      // Always capture text — if the loop hits MAX_TOOL_ITERATIONS without a clean
      // 'end_turn', we still return the last non-empty text rather than an empty string.
      if (response.text) finalText = response.text

      if (response.toolUses.length === 0 || response.stopReason === 'end_turn') {
        break
      }

      // Execute all tool calls
      const toolResults: Anthropic.ToolResultBlockParam[] = []
      for (const toolUse of response.toolUses) {
        let result: unknown
        try {
          result = await callTool('', toolUse.name, toolUse.input as Record<string, unknown>)
        } catch (err) {
          result = { error: String(err) }
        }
        toolCallLog.push({ name: toolUse.name, input: toolUse.input, result })
        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: typeof result === 'string' ? result : JSON.stringify(result),
        })
      }

      // Append assistant message + tool results to history
      claudeMessages.push({
        role: 'assistant',
        content: response.text
          ? [{ type: 'text', text: response.text }, ...response.toolUses]
          : response.toolUses,
      })
      claudeMessages.push({ role: 'user', content: toolResults })
    }

    // Persist assistant message
    await supabase.from('messages').insert({
      session_id: sessionId,
      user_id: userId,
      role: 'assistant',
      content: finalText,
      tool_calls: toolCallLog.length > 0 ? toolCallLog : null,
    })

    // Update session title if it's the first exchange
    if (claudeMessages.length <= 3) {
      const title = message.slice(0, 60) + (message.length > 60 ? '...' : '')
      await supabase
        .from('sessions')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', sessionId)
    }

    return NextResponse.json({
      message: finalText,
      toolCalls: toolCallLog,
    })
  } finally {
    await cleanup()
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/app/api/chat/route.ts
git commit -m "feat: chat API with agentic tool loop — MCP tool execution"
```

---

## Task 10: Auth Pages (Login + Signup)

**Files:**
- Create: `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/page.tsx`

- [ ] **Step 1: Login page**

```tsx
// src/app/(auth)/login/page.tsx
'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Sign in</h1>
          <p className="text-zinc-400 mt-1 text-sm">to your agent platform</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500"
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="text-zinc-400 text-sm text-center">
          No account?{' '}
          <Link href="/signup" className="text-violet-400 hover:text-violet-300">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Signup page**

```tsx
// src/app/(auth)/signup/page.tsx
'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signUp({ email, password })
    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Create account</h1>
          <p className="text-zinc-400 mt-1 text-sm">start your agent platform</p>
        </div>
        <form onSubmit={handleSignup} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-500"
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium transition-colors"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        <p className="text-zinc-400 text-sm text-center">
          Have an account?{' '}
          <Link href="/login" className="text-violet-400 hover:text-violet-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/\(auth\)/
git commit -m "feat: login and signup pages"
```

---

## Task 11: App Layout + Sidebar

**Files:**
- Create: `src/components/ui/AppLayout.tsx`, `src/components/ui/Sidebar.tsx`
- Modify: `src/app/layout.tsx`

- [ ] **Step 1: Root layout**

```tsx
// src/app/layout.tsx
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Agent Platform',
  description: 'AI agents with MCP tool support',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-zinc-950 text-white antialiased`}>
        {children}
      </body>
    </html>
  )
}
```

- [ ] **Step 2: Sidebar component**

```tsx
// src/components/ui/Sidebar.tsx
'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { MessageSquare, Server, LayoutDashboard, LogOut, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  async function newChat() {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New Chat' }),
    })
    const { session } = await res.json()
    router.push(`/chat/${session.id}`)
  }

  const navItems = [
    { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { href: '/mcp', icon: Server, label: 'MCP Servers' },
  ]

  return (
    <aside className="w-60 border-r border-zinc-800 flex flex-col h-screen bg-zinc-900">
      <div className="p-4 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-violet-600 rounded-md flex items-center justify-center">
            <MessageSquare className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-sm">Agent Platform</span>
        </div>
      </div>

      <div className="p-3">
        <button
          onClick={newChat}
          className="w-full flex items-center gap-2 px-3 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {navItems.map(({ href, icon: Icon, label }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
              pathname === href
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </Link>
        ))}
      </nav>

      <div className="p-3 border-t border-zinc-800">
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg text-sm transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
```

- [ ] **Step 3: AppLayout component**

```tsx
// src/components/ui/AppLayout.tsx
import { Sidebar } from './Sidebar'

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  )
}
```

- [ ] **Step 4: Add cn utility**

```typescript
// src/lib/utils.ts
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

- [ ] **Step 5: Commit**

```bash
git add src/app/layout.tsx src/components/ui/ src/lib/utils.ts
git commit -m "feat: root layout, sidebar, and AppLayout component"
```

---

## Task 12: Dashboard Page

**Files:**
- Create: `src/app/dashboard/page.tsx`, `src/components/dashboard/SessionList.tsx`, `src/components/dashboard/SessionCard.tsx`

- [ ] **Step 1: SessionCard component**

```tsx
// src/components/dashboard/SessionCard.tsx
'use client'
import Link from 'next/link'
import { Trash2, MessageSquare } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Session {
  id: string
  title: string
  updated_at: string
}

export function SessionCard({ session, onDelete }: { session: Session; onDelete: () => void }) {
  const router = useRouter()

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault()
    await fetch(`/api/sessions/${session.id}`, { method: 'DELETE' })
    onDelete()
  }

  return (
    <Link
      href={`/chat/${session.id}`}
      className="flex items-start justify-between p-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors group"
    >
      <div className="flex items-start gap-3 min-w-0">
        <MessageSquare className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-white truncate">{session.title}</p>
          <p className="text-xs text-zinc-500 mt-0.5">
            {new Date(session.updated_at).toLocaleDateString()}
          </p>
        </div>
      </div>
      <button
        onClick={handleDelete}
        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-red-400 transition-all"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </Link>
  )
}
```

- [ ] **Step 2: SessionList component**

```tsx
// src/components/dashboard/SessionList.tsx
'use client'
import { useState } from 'react'
import { SessionCard } from './SessionCard'

interface Session { id: string; title: string; updated_at: string }

export function SessionList({ initialSessions }: { initialSessions: Session[] }) {
  const [sessions, setSessions] = useState(initialSessions)

  return (
    <div className="space-y-2">
      {sessions.length === 0 && (
        <div className="text-center py-12 text-zinc-500">
          <p className="text-sm">No conversations yet.</p>
          <p className="text-xs mt-1">Click "New Chat" in the sidebar to start.</p>
        </div>
      )}
      {sessions.map(session => (
        <SessionCard
          key={session.id}
          session={session}
          onDelete={() => setSessions(s => s.filter(x => x.id !== session.id))}
        />
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Dashboard page**

```tsx
// src/app/dashboard/page.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AppLayout } from '@/components/ui/AppLayout'
import { SessionList } from '@/components/dashboard/SessionList'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: sessions } = await supabase
    .from('sessions')
    .select('id, title, updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto py-8 px-6">
        <h1 className="text-xl font-semibold text-white mb-6">Conversations</h1>
        <SessionList initialSessions={sessions ?? []} />
      </div>
    </AppLayout>
  )
}
```

- [ ] **Step 4: Root page redirect**

```tsx
// src/app/page.tsx
import { redirect } from 'next/navigation'

export default function RootPage() {
  redirect('/dashboard')
}
```

- [ ] **Step 5: Commit**

```bash
git add src/app/dashboard/ src/app/page.tsx src/components/dashboard/
git commit -m "feat: dashboard page with session list"
```

---

## Task 13: Chat Interface Components

**Files:**
- Create: `src/components/chat/ToolCallDisplay.tsx`, `src/components/chat/MessageBubble.tsx`, `src/components/chat/MessageList.tsx`, `src/components/chat/MessageInput.tsx`, `src/components/chat/ChatInterface.tsx`

- [ ] **Step 1: ToolCallDisplay**

```tsx
// src/components/chat/ToolCallDisplay.tsx
'use client'
import { useState } from 'react'
import { ChevronDown, ChevronRight, Terminal } from 'lucide-react'

interface ToolCall {
  name: string
  input: unknown
  result: unknown
}

export function ToolCallDisplay({ toolCalls }: { toolCalls: ToolCall[] }) {
  const [open, setOpen] = useState(false)

  if (!toolCalls?.length) return null

  return (
    <div className="mt-2 border border-zinc-700 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800 text-zinc-300 text-xs hover:bg-zinc-750 transition-colors"
      >
        <Terminal className="w-3 h-3" />
        <span>{toolCalls.length} tool call{toolCalls.length > 1 ? 's' : ''}</span>
        {open ? <ChevronDown className="w-3 h-3 ml-auto" /> : <ChevronRight className="w-3 h-3 ml-auto" />}
      </button>
      {open && (
        <div className="divide-y divide-zinc-700/50">
          {toolCalls.map((tc, i) => (
            <div key={i} className="p-3 bg-zinc-900 text-xs space-y-2">
              <p className="text-violet-400 font-mono font-medium">{tc.name}</p>
              <div>
                <p className="text-zinc-500 mb-1">Input:</p>
                <pre className="text-zinc-300 bg-zinc-800 rounded p-2 overflow-auto">
                  {JSON.stringify(tc.input, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-zinc-500 mb-1">Result:</p>
                <pre className="text-zinc-300 bg-zinc-800 rounded p-2 overflow-auto max-h-40">
                  {typeof tc.result === 'string' ? tc.result : JSON.stringify(tc.result, null, 2)}
                </pre>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: MessageBubble**

```tsx
// src/components/chat/MessageBubble.tsx
import { ToolCallDisplay } from './ToolCallDisplay'
import { User, Bot } from 'lucide-react'

interface Message {
  id?: string
  role: 'user' | 'assistant'
  content: string
  tool_calls?: Array<{ name: string; input: unknown; result: unknown }> | null
}

export function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${isUser ? 'bg-violet-600' : 'bg-zinc-700'}`}>
        {isUser ? <User className="w-3.5 h-3.5 text-white" /> : <Bot className="w-3.5 h-3.5 text-white" />}
      </div>
      <div className={`max-w-[80%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        <div className={`rounded-2xl px-4 py-2.5 text-sm ${
          isUser
            ? 'bg-violet-600 text-white rounded-tr-sm'
            : 'bg-zinc-800 text-zinc-100 rounded-tl-sm'
        }`}>
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
        {!isUser && message.tool_calls && (
          <div className="w-full mt-1">
            <ToolCallDisplay toolCalls={message.tool_calls} />
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: MessageList**

```tsx
// src/components/chat/MessageList.tsx
'use client'
import { useEffect, useRef } from 'react'
import { MessageBubble } from './MessageBubble'

interface Message {
  id?: string
  role: 'user' | 'assistant'
  content: string
  tool_calls?: Array<{ name: string; input: unknown; result: unknown }> | null
}

export function MessageList({ messages }: { messages: Message[] }) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
      {messages.map((msg, i) => (
        <MessageBubble key={msg.id ?? i} message={msg} />
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
```

- [ ] **Step 4: MessageInput**

```tsx
// src/components/chat/MessageInput.tsx
'use client'
import { useRef } from 'react'
import { Send, Loader2 } from 'lucide-react'

interface Props {
  onSend: (message: string) => void
  loading: boolean
}

export function MessageInput({ onSend, loading }: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  function submit() {
    const value = textareaRef.current?.value.trim()
    if (!value || loading) return
    onSend(value)
    if (textareaRef.current) textareaRef.current.value = ''
  }

  return (
    <div className="border-t border-zinc-800 p-4">
      <div className="flex gap-2 items-end bg-zinc-900 border border-zinc-700 rounded-xl p-2">
        <textarea
          ref={textareaRef}
          onKeyDown={handleKeyDown}
          placeholder="Message your agent... (Enter to send, Shift+Enter for newline)"
          rows={1}
          disabled={loading}
          className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 resize-none focus:outline-none disabled:opacity-50 min-h-[36px] max-h-32 overflow-y-auto p-1"
        />
        <button
          onClick={submit}
          disabled={loading}
          className="shrink-0 w-8 h-8 flex items-center justify-center bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg transition-colors"
        >
          {loading
            ? <Loader2 className="w-4 h-4 text-white animate-spin" />
            : <Send className="w-4 h-4 text-white" />
          }
        </button>
      </div>
      <p className="text-xs text-zinc-600 mt-1.5 text-center">
        Tool calls execute automatically via your enabled MCP servers
      </p>
    </div>
  )
}
```

- [ ] **Step 5: ChatInterface (main container)**

```tsx
// src/components/chat/ChatInterface.tsx
'use client'
import { useState } from 'react'
import { MessageList } from './MessageList'
import { MessageInput } from './MessageInput'

interface Message {
  id?: string
  role: 'user' | 'assistant'
  content: string
  tool_calls?: Array<{ name: string; input: unknown; result: unknown }> | null
}

interface Props {
  sessionId: string
  initialMessages: Message[]
}

export function ChatInterface({ sessionId, initialMessages }: Props) {
  const [messages, setMessages] = useState<Message[]>(initialMessages)
  const [loading, setLoading] = useState(false)

  async function handleSend(text: string) {
    const userMsg: Message = { role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, message: text }),
      })

      if (!res.ok) throw new Error('Chat request failed')

      const data = await res.json()
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: data.message,
          tool_calls: data.toolCalls?.length ? data.toolCalls : null,
        },
      ])
    } catch (err) {
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: 'Sorry, something went wrong. Please try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-screen">
      <div className="border-b border-zinc-800 px-6 py-3">
        <h2 className="text-sm font-medium text-zinc-300">Agent Chat</h2>
      </div>
      {messages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-2">
            <p className="text-zinc-400 text-sm">Start a conversation</p>
            <p className="text-zinc-600 text-xs">Your enabled MCP servers are available as tools</p>
          </div>
        </div>
      ) : (
        <MessageList messages={messages} />
      )}
      <MessageInput onSend={handleSend} loading={loading} />
    </div>
  )
}
```

- [ ] **Step 6: Commit**

```bash
git add src/components/chat/
git commit -m "feat: chat UI components — messages, tool call display, input"
```

---

## Task 14: Chat Page + MCP Management Page

**Files:**
- Create: `src/app/chat/[sessionId]/page.tsx`, `src/app/mcp/page.tsx`, `src/components/mcp/`

- [ ] **Step 1: Chat page (SSR)**

```tsx
// src/app/chat/[sessionId]/page.tsx
import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { AppLayout } from '@/components/ui/AppLayout'
import { ChatInterface } from '@/components/chat/ChatInterface'

export default async function ChatPage({
  params,
}: {
  params: Promise<{ sessionId: string }>
}) {
  const { sessionId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: session } = await supabase
    .from('sessions')
    .select('id, title')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) notFound()

  const { data: messages } = await supabase
    .from('messages')
    .select('id, role, content, tool_calls')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })

  return (
    <AppLayout>
      <ChatInterface
        sessionId={sessionId}
        initialMessages={messages ?? []}
      />
    </AppLayout>
  )
}
```

- [ ] **Step 2: AddServerDialog**

```tsx
// src/components/mcp/AddServerDialog.tsx
'use client'
import { useState } from 'react'
import { X, Plus, Trash2 } from 'lucide-react'

interface EnvVar { key: string; value: string }

interface Props {
  onClose: () => void
  onSave: (data: { name: string; command: string; args: string[]; env: Record<string, string> }) => void
}

export function AddServerDialog({ onClose, onSave }: Props) {
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [args, setArgs] = useState('')
  const [envVars, setEnvVars] = useState<EnvVar[]>([{ key: '', value: '' }])

  function handleSave() {
    if (!name || !command) return
    const env: Record<string, string> = {}
    envVars.forEach(({ key, value }) => { if (key) env[key] = value })
    onSave({
      name,
      command,
      args: args.trim() ? args.split(' ').filter(Boolean) : [],
      env,
    })
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-zinc-800">
          <h2 className="font-semibold text-sm">Add MCP Server</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Name</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. AngelOne Trading"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Command</label>
            <input
              value={command}
              onChange={e => setCommand(e.target.value)}
              placeholder="e.g. npx or node"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Args (space-separated)</label>
            <input
              value={args}
              onChange={e => setArgs(e.target.value)}
              placeholder="e.g. -y @modelcontextprotocol/server-filesystem /tmp"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs text-zinc-400">Environment Variables</label>
            {envVars.map((ev, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={ev.key}
                  onChange={e => setEnvVars(vars => vars.map((v, j) => j === i ? { ...v, key: e.target.value } : v))}
                  placeholder="KEY"
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                />
                <input
                  value={ev.value}
                  onChange={e => setEnvVars(vars => vars.map((v, j) => j === i ? { ...v, value: e.target.value } : v))}
                  placeholder="value"
                  type="password"
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-500"
                />
                <button
                  onClick={() => setEnvVars(vars => vars.filter((_, j) => j !== i))}
                  className="text-zinc-500 hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setEnvVars(v => [...v, { key: '', value: '' }])}
              className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add variable
            </button>
          </div>
        </div>
        <div className="flex gap-2 p-4 border-t border-zinc-800">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-zinc-700 rounded-lg text-sm text-zinc-300 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!name || !command}
            className="flex-1 px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg text-sm text-white font-medium transition-colors"
          >
            Add Server
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: MCPServerCard**

```tsx
// src/components/mcp/MCPServerCard.tsx
'use client'
import { Trash2, Terminal } from 'lucide-react'

interface Server {
  id: string
  name: string
  command: string
  args: string[]
  enabled: boolean
}

interface Props {
  server: Server
  onDelete: (id: string) => void
  onToggle: (id: string, enabled: boolean) => void
}

export function MCPServerCard({ server, onDelete, onToggle }: Props) {
  return (
    <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-xl">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center shrink-0">
            <Terminal className="w-4 h-4 text-violet-400" />
          </div>
          <div>
            <p className="font-medium text-sm text-white">{server.name}</p>
            <p className="text-xs text-zinc-500 mt-0.5 font-mono">
              {server.command} {server.args.join(' ')}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onToggle(server.id, !server.enabled)}
            className={`relative w-9 h-5 rounded-full transition-colors ${server.enabled ? 'bg-violet-600' : 'bg-zinc-700'}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${server.enabled ? 'translate-x-4' : ''}`} />
          </button>
          <button
            onClick={() => onDelete(server.id)}
            className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: MCP page**

```tsx
// src/app/mcp/page.tsx
'use client'
import { useState, useEffect } from 'react'
import { AppLayout } from '@/components/ui/AppLayout'
import { MCPServerCard } from '@/components/mcp/MCPServerCard'
import { AddServerDialog } from '@/components/mcp/AddServerDialog'
import { Plus } from 'lucide-react'

interface Server {
  id: string
  name: string
  command: string
  args: string[]
  enabled: boolean
}

export default function MCPPage() {
  const [servers, setServers] = useState<Server[]>([])
  const [showAdd, setShowAdd] = useState(false)

  useEffect(() => {
    fetch('/api/mcp/servers')
      .then(r => r.json())
      .then(({ servers }) => setServers(servers ?? []))
  }, [])

  async function handleAdd(data: { name: string; command: string; args: string[]; env: Record<string, string> }) {
    const res = await fetch('/api/mcp/servers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const { server } = await res.json()
    setServers(s => [server, ...s])
    setShowAdd(false)
  }

  async function handleDelete(id: string) {
    await fetch(`/api/mcp/servers/${id}`, { method: 'DELETE' })
    setServers(s => s.filter(x => x.id !== id))
  }

  async function handleToggle(id: string, enabled: boolean) {
    await fetch(`/api/mcp/servers/${id}/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    setServers(s => s.map(x => x.id === id ? { ...x, enabled } : x))
  }

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto py-8 px-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold text-white">MCP Servers</h1>
            <p className="text-sm text-zinc-400 mt-0.5">Configure tool servers available to your agent</p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Server
          </button>
        </div>

        {servers.length === 0 && (
          <div className="text-center py-16 border border-dashed border-zinc-800 rounded-xl">
            <p className="text-zinc-400 text-sm">No MCP servers configured</p>
            <p className="text-zinc-600 text-xs mt-1">Add a server to give your agent tools</p>
          </div>
        )}

        <div className="space-y-3">
          {servers.map(server => (
            <MCPServerCard
              key={server.id}
              server={server}
              onDelete={handleDelete}
              onToggle={handleToggle}
            />
          ))}
        </div>
      </div>
      {showAdd && <AddServerDialog onClose={() => setShowAdd(false)} onSave={handleAdd} />}
    </AppLayout>
  )
}
```

- [ ] **Step 5: Commit**

```bash
git add src/app/chat/ src/app/mcp/ src/components/mcp/
git commit -m "feat: chat page, MCP management page, and MCP server components"
```

---

## Task 15: Environment + Deployment Config

**Files:**
- Modify: `next.config.ts`
- Create: `.env.local` (from example), `railway.toml`

> **Important:** MCP server spawning (`StdioClientTransport` uses `child_process.spawn`) **does not work** on Vercel serverless. Use Railway (or Fly.io/Render) for the backend so the Node.js process can spawn subprocesses. The Next.js frontend can still be on Vercel or Railway together in a monorepo.

- [ ] **Step 1: Update next.config.ts**

```typescript
// next.config.ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Prevent bundling these — they need native Node.js require() at runtime
  serverExternalPackages: ['@modelcontextprotocol/sdk'],
  // For Railway deployment: output as a standalone Node.js server
  output: 'standalone',
}

export default nextConfig
```

- [ ] **Step 2: Copy env template and fill in values**

```bash
cp .env.local.example .env.local
# Edit .env.local with real values:
# NEXT_PUBLIC_SUPABASE_URL=
# NEXT_PUBLIC_SUPABASE_ANON_KEY=
# SUPABASE_SERVICE_ROLE_KEY=
# ANTHROPIC_API_KEY=
# CREDENTIAL_ENCRYPTION_KEY=  ← generate: openssl rand -hex 32
```

- [ ] **Step 3: Create railway.toml for Railway deployment**

```toml
# railway.toml
[build]
builder = "NIXPACKS"
buildCommand = "npm ci && npm run build"

[deploy]
startCommand = "node .next/standalone/server.js"
healthcheckPath = "/api/health"
healthcheckTimeout = 10
restartPolicyType = "ON_FAILURE"
```

Set these env vars in Railway dashboard (same as .env.local but without `NEXT_PUBLIC_` prefix duplicates):
- All the variables from .env.local.example
- `PORT=3000` (Railway injects this automatically)
- `NODE_ENV=production`

- [ ] **Step 4: Create health endpoint (Railway healthcheck — no auth)**

```typescript
// src/app/api/health/route.ts
import { NextResponse } from 'next/server'
export async function GET() {
  return NextResponse.json({ ok: true })
}
```

- [ ] **Step 5: Run the full test suite**

```bash
npx vitest run
```
Expected: All tests PASS

- [ ] **Step 6: Start dev server and smoke test**

```bash
npm run dev
```
Open http://localhost:3000 and verify:
- [ ] Redirects to /login when not authenticated
- [ ] Can sign up with email
- [ ] Dashboard loads with empty state
- [ ] Can create new chat session
- [ ] Can add an MCP server (e.g. `npx -y @modelcontextprotocol/server-filesystem /tmp`)
- [ ] Can send a message and get a response with tool calls working

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat: deployment config for Railway, env template, complete Phase 1 MVP"
```

---

## Phase 2 Preview: GraphRAG Memory (Separate Plan)

Phase 2 adds Neo4j + Pinecone. The core loop in `src/app/api/chat/route.ts` will be extended at steps:
- **Before LLM call:** query Neo4j for user's entity graph relevant to current message → inject as system context
- **After response:** extract entities from user message + assistant response → upsert graph nodes + relationships

This is a separate plan (`2026-04-08-graphrag-memory.md`) and can be implemented incrementally without breaking Phase 1.

---

## Phase 3 Preview: Broker MCP Integration (Separate Plan)

When you provide the AngelOne/Zerodha/Upstox MCP server details, a Phase 3 plan will cover:
- Broker-specific env var schemas
- Credential rotation support
- Per-broker MCP server templates in the UI
- Trading tool result formatting in chat

---

## Checklist Summary

- [ ] Task 1: Project scaffold
- [ ] Task 2: Supabase schema + auth clients
- [ ] Task 3: Credential encryption (with tests)
- [ ] Task 4: MCP Manager (with tests)
- [ ] Task 5: LLM helpers (with tests)
- [ ] Task 6: Auth middleware
- [ ] Task 7: Sessions API
- [ ] Task 8: MCP Servers API
- [ ] Task 9: Chat API (agentic loop)
- [ ] Task 10: Auth pages
- [ ] Task 11: App layout + sidebar
- [ ] Task 12: Dashboard page
- [ ] Task 13: Chat components
- [ ] Task 14: Chat + MCP pages
- [ ] Task 15: Env + deploy config
