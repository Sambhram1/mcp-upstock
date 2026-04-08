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

  const body = await req.json()
  const { sessionId, message } = body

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

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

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

  // Get user's enabled MCP servers
  const { data: mcpServers } = await supabase
    .from('mcp_servers')
    .select('id, name, command, args, env_encrypted')
    .eq('user_id', userId)
    .eq('enabled', true)

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const serverConfigs = (mcpServers ?? []).map((server) => ({
    id: server.id,
    command: server.command,
    args: server.args ?? [],
    env: server.env_encrypted
      ? (() => {
          try {
            return JSON.parse(decrypt(server.env_encrypted, encryptionKey))
          } catch {
            return {}
          }
        })()
      : {},
  }))

  // Spawn MCP servers (gracefully degrade if unavailable)
  const { tools, callTool, cleanup } = await spawnMCPServers(serverConfigs).catch((err) => {
    console.error('MCP spawn error:', err)
    return {
      tools: [] as SpawnedMCP['tools'],
      callTool: async () => ({}),
      cleanup: async () => {},
      managers: [],
    }
  })

  type SpawnedMCP = Awaited<ReturnType<typeof spawnMCPServers>>

  try {
    const anthropicTools: Anthropic.Tool[] = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema as Anthropic.Tool['input_schema'],
    }))

    let finalText = ''
    const toolCallLog: Array<{ name: string; input: unknown; result: unknown }> = []
    let iteration = 0

    // Agentic loop: keep running until end_turn or no tool uses
    while (iteration < MAX_TOOL_ITERATIONS) {
      const response = await sendMessage(claudeMessages, anthropicTools)
      iteration++

      // Always capture text — ensures we return the last non-empty text
      // even if the loop hits MAX_TOOL_ITERATIONS without a clean end_turn.
      if (response.text) finalText = response.text

      if (response.toolUses.length === 0 || response.stopReason === 'end_turn') {
        break
      }

      // Execute all tool calls in this turn
      const toolResults: Anthropic.ToolResultBlockParam[] = []
      for (const toolUse of response.toolUses) {
        let result: unknown
        try {
          result = await callTool(toolUse.name, toolUse.input as Record<string, unknown>)
        } catch (err) {
          result = { error: String(err) }
        }
        toolCallLog.push({ name: toolUse.name, input: toolUse.input, result })
        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content:
            typeof result === 'string' ? result : JSON.stringify(result),
        })
      }

      // Append assistant turn (text + tool uses) + tool results to history
      claudeMessages.push({
        role: 'assistant',
        content: response.text
          ? [{ type: 'text', text: response.text }, ...response.toolUses]
          : (response.toolUses as Anthropic.ContentBlockParam[]),
      })
      claudeMessages.push({ role: 'user', content: toolResults })
    }

    // Persist final assistant message
    await supabase.from('messages').insert({
      session_id: sessionId,
      user_id: userId,
      role: 'assistant',
      content: finalText,
      tool_calls: toolCallLog.length > 0 ? toolCallLog : null,
    })

    // Auto-title session from first message
    if ((history ?? []).length <= 1) {
      const title = message.slice(0, 60) + (message.length > 60 ? '...' : '')
      await supabase
        .from('sessions')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', sessionId)
    }

    return NextResponse.json({ message: finalText, toolCalls: toolCallLog })
  } finally {
    await cleanup()
  }
}
