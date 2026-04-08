'use client'
import { useState } from 'react'
import { SessionCard } from './SessionCard'

interface Session {
  id: string
  title: string
  updated_at: string
}

export function SessionList({ initialSessions }: { initialSessions: Session[] }) {
  const [sessions, setSessions] = useState(initialSessions)

  return (
    <div className="space-y-2">
      {sessions.length === 0 && (
        <div className="text-center py-16 border border-dashed border-zinc-800 rounded-xl">
          <MessageSquareEmpty />
          <p className="text-zinc-400 text-sm mt-3">No conversations yet</p>
          <p className="text-zinc-600 text-xs mt-1">
            Click &quot;New Chat&quot; in the sidebar to start
          </p>
        </div>
      )}
      {sessions.map((session) => (
        <SessionCard
          key={session.id}
          session={session}
          onDelete={() => setSessions((s) => s.filter((x) => x.id !== session.id))}
        />
      ))}
    </div>
  )
}

function MessageSquareEmpty() {
  return (
    <svg
      className="w-10 h-10 text-zinc-700 mx-auto"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
      />
    </svg>
  )
}
