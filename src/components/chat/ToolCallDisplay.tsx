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
    <div className="mt-2 border border-zinc-700/60 rounded-lg overflow-hidden text-xs">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800/80 text-zinc-400 hover:text-zinc-300 transition-colors"
      >
        <Terminal className="w-3 h-3 text-violet-400 shrink-0" />
        <span className="font-medium">
          {toolCalls.length} tool call{toolCalls.length > 1 ? 's' : ''}
        </span>
        <span className="text-zinc-600 truncate flex-1 text-left">
          · {toolCalls.map((t) => t.name).join(', ')}
        </span>
        {open ? (
          <ChevronDown className="w-3 h-3 ml-auto shrink-0" />
        ) : (
          <ChevronRight className="w-3 h-3 ml-auto shrink-0" />
        )}
      </button>
      {open && (
        <div className="divide-y divide-zinc-800">
          {toolCalls.map((tc, i) => (
            <div key={i} className="p-3 bg-zinc-900 space-y-2">
              <p className="text-violet-400 font-mono font-semibold">{tc.name}</p>
              <div>
                <p className="text-zinc-600 mb-1 uppercase tracking-wider text-[10px]">
                  Input
                </p>
                <pre className="text-zinc-300 bg-zinc-800 rounded p-2 overflow-x-auto text-[11px] leading-relaxed">
                  {JSON.stringify(tc.input, null, 2)}
                </pre>
              </div>
              <div>
                <p className="text-zinc-600 mb-1 uppercase tracking-wider text-[10px]">
                  Result
                </p>
                <pre className="text-zinc-300 bg-zinc-800 rounded p-2 overflow-x-auto max-h-48 text-[11px] leading-relaxed">
                  {typeof tc.result === 'string'
                    ? tc.result
                    : JSON.stringify(tc.result, null, 2)}
                </pre>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
