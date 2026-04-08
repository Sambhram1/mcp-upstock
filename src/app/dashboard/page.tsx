import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { AppLayout } from '@/components/ui/AppLayout'
import { SessionList } from '@/components/dashboard/SessionList'

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: sessions } = await supabase
    .from('sessions')
    .select('id, title, updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  const { data: mcpCount } = await supabase
    .from('mcp_servers')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('enabled', true)

  return (
    <AppLayout>
      <div className="max-w-2xl mx-auto py-8 px-6">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-zinc-400 mt-1 text-sm">
            {(mcpCount as unknown as { count: number })?.count ?? 0} active MCP server
            {((mcpCount as unknown as { count: number })?.count ?? 0) !== 1 ? 's' : ''} ·{' '}
            {sessions?.length ?? 0} conversation
            {(sessions?.length ?? 0) !== 1 ? 's' : ''}
          </p>
        </div>

        <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider mb-3">
          Recent Conversations
        </h2>
        <SessionList initialSessions={sessions ?? []} />
      </div>
    </AppLayout>
  )
}
