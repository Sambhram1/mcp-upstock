import { ToolCallDisplay } from './ToolCallDisplay'
import { User, Bot } from 'lucide-react'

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

export function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div
        className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center mt-0.5 ${
          isUser ? 'bg-violet-600' : 'bg-zinc-700'
        }`}
      >
        {isUser ? (
          <User className="w-3.5 h-3.5 text-white" />
        ) : (
          <Bot className="w-3.5 h-3.5 text-white" />
        )}
      </div>
      <div className={`max-w-[80%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
            isUser
              ? 'bg-violet-600 text-white rounded-tr-sm'
              : 'bg-zinc-800 text-zinc-100 rounded-tl-sm'
          }`}
        >
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
        {!isUser && message.tool_calls && message.tool_calls.length > 0 && (
          <div className="w-full mt-1">
            <ToolCallDisplay toolCalls={message.tool_calls} />
          </div>
        )}
      </div>
    </div>
  )
}
