'use client'
import { Terminal, Trash2, CheckCircle2, XCircle } from 'lucide-react'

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
  const commandPreview = [server.command, ...(server.args ?? [])].join(' ')
  const truncated =
    commandPreview.length > 60 ? commandPreview.slice(0, 57) + '...' : commandPreview

  return (
    <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-xl hover:border-zinc-700 transition-colors">
      <div className="flex items-start justify-between gap-3">
        {/* Left: icon + info */}
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              server.enabled ? 'bg-violet-600/20' : 'bg-zinc-800'
            }`}
          >
            <Terminal
              className={`w-4 h-4 ${server.enabled ? 'text-violet-400' : 'text-zinc-500'}`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-medium text-sm text-white">{server.name}</p>
              {server.enabled ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5 font-mono truncate" title={commandPreview}>
              {truncated}
            </p>
          </div>
        </div>

        {/* Right: toggle + delete */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onToggle(server.id, !server.enabled)}
            title={server.enabled ? 'Disable' : 'Enable'}
            className={`relative w-9 h-5 rounded-full transition-colors ${
              server.enabled ? 'bg-violet-600' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                server.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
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
