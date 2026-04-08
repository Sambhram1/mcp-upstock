import Anthropic from '@anthropic-ai/sdk'

// Lazy singleton — avoids throwing in test environments (jsdom) at import time
let _anthropic: Anthropic | null = null
function getClient(): Anthropic {
  if (!_anthropic) {
    _anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  }
  return _anthropic
}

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
    .filter((m) => m.content)
    .map((m) => ({
      role: m.role,
      content: m.content ?? '',
    }))
}

export function extractTextFromContent(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
}

export function extractToolUses(content: Anthropic.ContentBlock[]): Anthropic.ToolUseBlock[] {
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
  const response = await getClient().messages.create({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system:
      systemPrompt ??
      'You are a helpful AI assistant with access to financial trading tools via MCP servers. When a user asks about stocks, trades, portfolio, or market data, use the available tools to get real-time data. Always check auth status before trading operations.',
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
