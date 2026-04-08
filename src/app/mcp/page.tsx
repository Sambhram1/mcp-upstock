'use client'
import { useState, useEffect } from 'react'
import { AppLayout } from '@/components/ui/AppLayout'
import { MCPServerCard } from '@/components/mcp/MCPServerCard'
import { AddServerDialog } from '@/components/mcp/AddServerDialog'
import { Plus, Server } from 'lucide-react'

interface Server {
  id: string
  name: string
  command: string
  args: string[]
  enabled: boolean
}

export default function MCPPage() {
  const [servers, setServers] = useState<Server[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/mcp/servers')
      .then((r) => r.json())
      .then(({ servers }) => setServers(servers ?? []))
      .finally(() => setLoading(false))
  }, [])

  async function handleAdd(data: {
    name: string
    command: string
    args: string[]
    env: Record<string, string>
  }) {
    const res = await fetch('/api/mcp/servers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const { server } = await res.json()
    if (server) setServers((s) => [server, ...s])
    setShowAdd(false)
  }

  async function handleDelete(id: string) {
    await fetch(`/api/mcp/servers/${id}`, { method: 'DELETE' })
    setServers((s) => s.filter((x) => x.id !== id))
  }

  async function handleToggle(id: string, enabled: boolean) {
    await fetch(`/api/mcp/servers/${id}/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    setServers((s) => s.map((x) => (x.id === id ? { ...x, enabled } : x)))
  }

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto py-8 px-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-xl font-semibold text-white">MCP Servers</h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              Configure tool servers available to your agent
            </p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Server
          </button>
        </div>

        {/* Info box about Upstox */}
        {servers.length === 0 && !loading && (
          <div className="mb-6 p-4 bg-zinc-900 border border-zinc-700 rounded-xl">
            <p className="text-sm font-medium text-zinc-300 mb-1">Getting started with Upstox</p>
            <ol className="text-xs text-zinc-500 space-y-1 list-decimal list-inside">
              <li>Click &quot;Add Server&quot; and select the Upstox template</li>
              <li>Enter your Upstox Client ID and Client Secret</li>
              <li>In chat, ask your agent to &quot;check auth status&quot;</li>
              <li>Use &quot;set_access_token&quot; tool to authenticate with your token</li>
            </ol>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 bg-zinc-900 border border-zinc-800 rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && servers.length === 0 && (
          <div className="text-center py-16 border border-dashed border-zinc-800 rounded-xl">
            <Server className="w-10 h-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-400 text-sm">No MCP servers configured</p>
            <p className="text-zinc-600 text-xs mt-1">Add a server to give your agent tools</p>
          </div>
        )}

        {/* Server list */}
        <div className="space-y-3">
          {servers.map((server) => (
            <MCPServerCard
              key={server.id}
              server={server}
              onDelete={handleDelete}
              onToggle={handleToggle}
            />
          ))}
        </div>

        {/* Active servers hint */}
        {servers.filter((s) => s.enabled).length > 0 && (
          <p className="text-xs text-zinc-600 text-center mt-6">
            {servers.filter((s) => s.enabled).length} server
            {servers.filter((s) => s.enabled).length !== 1 ? 's' : ''} active · tools spawn on
            each chat message
          </p>
        )}
      </div>

      {showAdd && <AddServerDialog onClose={() => setShowAdd(false)} onSave={handleAdd} />}
    </AppLayout>
  )
}
