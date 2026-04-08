/**
 * LLM integration via OpenRouter (OpenAI-compatible API).
 * Model: Qwen3 235B (qwen/qwen3-235b-a22b)
 */

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'
const MODEL = process.env.OPENROUTER_MODEL ?? 'qwen/qwen3-235b-a22b'

const DEFAULT_SYSTEM =
  'You are a helpful AI assistant with access to financial trading tools via MCP servers. ' +
  'When a user asks about stocks, trades, portfolio, or market data, use the available tools ' +
  'to get real-time data. Always check auth status before trading operations.'

// ─── OpenAI-compatible types ──────────────────────────────────────────────────

export interface OAIToolCall {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string // JSON string
  }
}

export interface OAIMessage {
  role: 'user' | 'assistant' | 'system' | 'tool'
  content: string | null
  tool_calls?: OAIToolCall[]
  tool_call_id?: string
}

export interface OAITool {
  type: 'function'
  function: {
    name: string
    description?: string
    parameters: Record<string, unknown>
  }
}

export interface ChatResponse {
  text: string
  toolCalls: OAIToolCall[]
  finishReason: string
}

// ─── Stored message → OAI message ────────────────────────────────────────────

export interface StoredMessage {
  role: 'user' | 'assistant'
  content: string | null
  tool_calls: unknown
}

export function buildMessages(messages: StoredMessage[]): OAIMessage[] {
  return messages
    .filter((m) => m.content)
    .map((m) => ({ role: m.role, content: m.content! }))
}

// ─── Strip Qwen3 <think>…</think> blocks from response text ──────────────────

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()
}

// ─── Core API call ────────────────────────────────────────────────────────────

export async function sendMessage(
  messages: OAIMessage[],
  tools: OAITool[] = [],
  systemPrompt?: string
): Promise<ChatResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set')
  }

  const allMessages: OAIMessage[] = [
    { role: 'system', content: systemPrompt ?? DEFAULT_SYSTEM },
    ...messages,
  ]

  const body: Record<string, unknown> = {
    model: MODEL,
    messages: allMessages,
    temperature: 0.6,
    // Disable thinking mode for faster tool-use responses
    // Qwen3 supports this via extra_body on OpenRouter
    extra_body: { thinking: { type: 'disabled' } },
  }

  if (tools.length > 0) {
    body.tools = tools
    body.tool_choice = 'auto'
  }

  const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://agent-platform.app',
      'X-Title': 'Agent Platform',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`OpenRouter ${res.status}: ${errText}`)
  }

  const data = await res.json()
  const choice = data.choices?.[0]
  if (!choice) throw new Error('No choices returned from OpenRouter')

  const msg = choice.message
  const rawText: string = msg.content ?? ''

  return {
    text: stripThinking(rawText),
    toolCalls: msg.tool_calls ?? [],
    finishReason: choice.finish_reason ?? 'stop',
  }
}
