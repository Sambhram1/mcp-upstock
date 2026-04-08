'use client'
import { useState } from 'react'
import { MessageList } from './MessageList'
import { MessageInput } from './MessageInput'

interface ToolCall {
  name: string
  input: unknown
  result: unknown
}

interface Message {
  id?: string
  role: 'user' | 'assistant'
  content: string
  tool_calls?: ToolCall[] | null
}

interface Props {
  sessionId: string
  initialMessages: Message[]
  sessionTitle?: string
}

export function ChatInterface({ sessionId, initialMessages, sessionTitle }: Props) {
  const [messages, setMessages] = useState<Message[]>(initialMessages)
  const [loading, setLoading] = useState(false)

  async function handleSend(text: string) {
    const userMsg: Message = { role: 'user', content: text }
    setMessages((prev) => [...prev, userMsg])
    setLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, message: text }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? 'Chat request failed')
      }

      const data = await res.json()
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.message || '(no response)',
          tool_calls: data.toolCalls?.length ? data.toolCalls : null,
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${err instanceof Error ? err.message : 'Something went wrong. Please try again.'}`,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="border-b border-zinc-800 px-6 py-3 bg-zinc-950 shrink-0">
        <h2 className="text-sm font-medium text-zinc-300 truncate">
          {sessionTitle ?? 'Agent Chat'}
        </h2>
        <p className="text-xs text-zinc-600 mt-0.5">
          {loading ? 'Agent is thinking...' : 'Ready'}
        </p>
      </div>

      {/* Messages or empty state */}
      {messages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3 px-6">
            <div className="w-12 h-12 bg-zinc-800 rounded-2xl flex items-center justify-center mx-auto">
              <svg
                className="w-6 h-6 text-violet-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M13 7l5 5m0 0l-5 5m5-5H6"
                />
              </svg>
            </div>
            <div>
              <p className="text-white font-medium">Start a conversation</p>
              <p className="text-zinc-500 text-sm mt-1">
                Your enabled MCP servers are available as tools
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center mt-4">
              {[
                'What are my holdings?',
                'Show my P&L today',
                'Get LTP for RELIANCE',
                'Check auth status',
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => handleSend(suggestion)}
                  disabled={loading}
                  className="text-xs px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-full text-zinc-300 transition-colors disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <MessageList messages={messages} />
      )}

      <MessageInput onSend={handleSend} loading={loading} />
    </div>
  )
}
