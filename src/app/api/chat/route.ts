import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { sendMessage, buildMessages, type OAIMessage, type OAITool } from '@/lib/llm'
import { spawnMCPServers } from '@/lib/mcp-manager'
import { decrypt } from '@/lib/credentials'

const MAX_TOOL_ITERATIONS = 10

export async function POST(req: NextRequest) {
  try {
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

    // Load conversation history (only user/assistant text messages — no tool internals)
    const { data: history } = await supabase
      .from('messages')
      .select('role, content, tool_calls')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })

    const conversationMessages = buildMessages(history ?? [])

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

    // Spawn MCP servers — gracefully degrade if unavailable
    type SpawnedMCP = Awaited<ReturnType<typeof spawnMCPServers>>
    const { tools: mcpTools, callTool, cleanup } = await spawnMCPServers(serverConfigs).catch(
      (err) => {
        console.error('MCP spawn error:', err)
        return {
          tools: [] as SpawnedMCP['tools'],
          callTool: async () => ({}),
          cleanup: async () => {},
          managers: [],
        }
      }
    )

    // Convert MCP tools → OpenAI function format
    const oaiTools: OAITool[] = mcpTools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema,
      },
    }))

    try {
      let finalText = ''
      const toolCallLog: Array<{ name: string; input: unknown; result: unknown }> = []
      let iteration = 0

      // Working message list — grows as the agentic loop adds tool call turns
      const messages: OAIMessage[] = [...conversationMessages]

      // Agentic loop: LLM → tool calls → results → LLM → ... until stop
      while (iteration < MAX_TOOL_ITERATIONS) {
        const response = await sendMessage(messages, oaiTools)
        iteration++

        // Always capture text so MAX_TOOL_ITERATIONS doesn't return empty string
        if (response.text) finalText = response.text

        if (response.toolCalls.length === 0 || response.finishReason === 'stop') {
          break
        }

        // Append assistant message (with tool_calls) to conversation
        messages.push({
          role: 'assistant',
          content: response.text || null,
          tool_calls: response.toolCalls,
        })

        // Execute each tool call and append tool result messages
        for (const tc of response.toolCalls) {
          let result: unknown
          let parsedArgs: Record<string, unknown> | null = null

          try {
            parsedArgs = JSON.parse(tc.function.arguments) as Record<string, unknown>
            result = await callTool(tc.function.name, parsedArgs)
          } catch (err) {
            result = { error: String(err) }
          }

          toolCallLog.push({
            name: tc.function.name,
            input: parsedArgs ?? tc.function.arguments,
            result,
          })

          let toolContent = ''
          try {
            toolContent = typeof result === 'string' ? result : JSON.stringify(result)
          } catch (err) {
            toolContent = JSON.stringify({ error: 'Tool result serialization failed' })
          }

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: toolContent,
          })
        }
      }

      // Persist final assistant message
      await supabase.from('messages').insert({
        session_id: sessionId,
        user_id: userId,
        role: 'assistant',
        content: finalText,
        tool_calls: toolCallLog.length > 0 ? toolCallLog : null,
      })

      // Auto-title session from first user message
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
  } catch (err) {
    console.error('Chat API error:', err)
    const message = err instanceof Error ? err.message : 'Chat request failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
