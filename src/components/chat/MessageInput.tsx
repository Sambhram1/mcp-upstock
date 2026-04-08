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
    if (textareaRef.current) {
      textareaRef.current.value = ''
      textareaRef.current.style.height = 'auto'
    }
  }

  function handleInput() {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`
    }
  }

  return (
    <div className="border-t border-zinc-800 p-4 bg-zinc-950">
      <div className="flex gap-2 items-end bg-zinc-900 border border-zinc-700 rounded-xl p-2 focus-within:border-zinc-500 transition-colors">
        <textarea
          ref={textareaRef}
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          placeholder="Ask your agent... (Enter to send, Shift+Enter for newline)"
          rows={1}
          disabled={loading}
          className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 resize-none focus:outline-none disabled:opacity-50 min-h-[36px] max-h-32 py-1 px-1"
        />
        <button
          onClick={submit}
          disabled={loading}
          className="shrink-0 w-8 h-8 flex items-center justify-center bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg transition-colors"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 text-white animate-spin" />
          ) : (
            <Send className="w-4 h-4 text-white" />
          )}
        </button>
      </div>
      <p className="text-xs text-zinc-700 mt-1.5 text-center">
        Tool calls execute automatically via your enabled MCP servers
      </p>
    </div>
  )
}
