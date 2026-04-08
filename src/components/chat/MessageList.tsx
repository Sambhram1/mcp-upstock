'use client'
import { useEffect, useRef } from 'react'
import { MessageBubble } from './MessageBubble'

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
