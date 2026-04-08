'use client'
import { useState } from 'react'
import { X, Plus, Trash2, Info } from 'lucide-react'

interface EnvVar {
  key: string
  value: string
}

interface Props {
  onClose: () => void
  onSave: (data: {
    name: string
    command: string
    args: string[]
    env: Record<string, string>
  }) => void
}

// Pre-built templates for known broker MCPs
const TEMPLATES = [
  {
    label: 'Upstox',
    name: 'Upstox Trading',
    command: 'node',
    args: ['C:/Users/sambh/upstox-mcp-server/dist/server.js'],
    envKeys: ['UPSTOX_CLIENT_ID', 'UPSTOX_CLIENT_SECRET', 'REDIRECT_URI', 'UPSTOX_ACCESS_TOKEN'],
    hint: 'After adding, use "set_access_token" tool to authenticate',
  },
  {
    label: 'Custom',
    name: '',
    command: '',
    args: [],
    envKeys: [],
    hint: '',
  },
]

export function AddServerDialog({ onClose, onSave }: Props) {
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [args, setArgs] = useState('')
  const [envVars, setEnvVars] = useState<EnvVar[]>([{ key: '', value: '' }])
  const [selectedTemplate, setSelectedTemplate] = useState<(typeof TEMPLATES)[0] | null>(null)

  function applyTemplate(template: (typeof TEMPLATES)[0]) {
    setSelectedTemplate(template)
    setName(template.name)
    setCommand(template.command)
    setArgs(template.args.join(' '))
    setEnvVars(
      template.envKeys.length > 0
        ? template.envKeys.map((key) => ({ key, value: '' }))
        : [{ key: '', value: '' }]
    )
  }

  function handleSave() {
    if (!name || !command) return
    const env: Record<string, string> = {}
    envVars.forEach(({ key, value }) => {
      if (key) env[key] = value
    })
    onSave({
      name,
      command,
      args: args.trim() ? args.split(' ').filter(Boolean) : [],
      env,
    })
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-800 sticky top-0 bg-zinc-900">
          <h2 className="font-semibold text-sm text-white">Add MCP Server</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-white transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Quick templates */}
          <div className="space-y-2">
            <label className="text-xs text-zinc-400 uppercase tracking-wider">Quick Start</label>
            <div className="flex gap-2 flex-wrap">
              {TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  onClick={() => applyTemplate(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors ${
                    selectedTemplate?.label === t.label
                      ? 'bg-violet-600/20 border-violet-500 text-violet-300'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {selectedTemplate?.hint && (
              <div className="flex items-start gap-2 text-xs text-zinc-500 bg-zinc-800/50 rounded-lg p-2.5">
                <Info className="w-3 h-3 mt-0.5 shrink-0 text-violet-400" />
                <span>{selectedTemplate.hint}</span>
              </div>
            )}
          </div>

          {/* Name */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Server Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Upstox Trading"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          {/* Command */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Command</label>
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="e.g. node or npx"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          {/* Args */}
          <div className="space-y-1">
            <label className="text-xs text-zinc-400">Arguments (space-separated)</label>
            <input
              value={args}
              onChange={(e) => setArgs(e.target.value)}
              placeholder="e.g. /path/to/server.js or -y @scope/package"
              className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>

          {/* Environment Variables */}
          <div className="space-y-2">
            <label className="text-xs text-zinc-400">
              Environment Variables{' '}
              <span className="text-zinc-600">(encrypted at rest)</span>
            </label>
            {envVars.map((ev, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={ev.key}
                  onChange={(e) =>
                    setEnvVars((vars) =>
                      vars.map((v, j) => (j === i ? { ...v, key: e.target.value } : v))
                    )
                  }
                  placeholder="VARIABLE_NAME"
                  className="w-2/5 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 font-mono focus:outline-none focus:border-violet-500 transition-colors"
                />
                <input
                  value={ev.value}
                  onChange={(e) =>
                    setEnvVars((vars) =>
                      vars.map((v, j) => (j === i ? { ...v, value: e.target.value } : v))
                    )
                  }
                  placeholder="value"
                  type="password"
                  className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-violet-500 transition-colors"
                />
                <button
                  onClick={() => setEnvVars((vars) => vars.filter((_, j) => j !== i))}
                  className="text-zinc-600 hover:text-red-400 transition-colors p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              onClick={() => setEnvVars((v) => [...v, { key: '', value: '' }])}
              className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" /> Add variable
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-2 p-4 border-t border-zinc-800 sticky bottom-0 bg-zinc-900">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-zinc-700 rounded-lg text-sm text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!name || !command}
            className="flex-1 px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg text-sm text-white font-medium transition-colors"
          >
            Add Server
          </button>
        </div>
      </div>
    </div>
  )
}
