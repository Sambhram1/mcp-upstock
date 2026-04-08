'use client'
import Link from 'next/link'
import { Trash2, MessageSquare } from 'lucide-react'

interface Session {
  id: string
  title: string
  updated_at: string
}

interface Props {
  session: Session
  onDelete: () => void
}

export function SessionCard({ session, onDelete }: Props) {
  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    await fetch(`/api/sessions/${session.id}`, { method: 'DELETE' })
    onDelete()
  }

  return (
    <Link
      href={`/chat/${session.id}`}
      className="flex items-start justify-between p-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors group"
    >
      <div className="flex items-start gap-3 min-w-0">
        <MessageSquare className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-white truncate">{session.title}</p>
          <p className="text-xs text-zinc-500 mt-0.5">
            {new Date(session.updated_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
        </div>
      </div>
      <button
        onClick={handleDelete}
        className="opacity-0 group-hover:opacity-100 p-1 text-zinc-500 hover:text-red-400 transition-all shrink-0 ml-2"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </Link>
  )
}
