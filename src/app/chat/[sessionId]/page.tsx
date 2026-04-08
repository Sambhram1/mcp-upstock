import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { AppLayout } from '@/components/ui/AppLayout'
import { ChatInterface } from '@/components/chat/ChatInterface'

export default async function ChatPage({
  params,
}: {
  params: Promise<{ sessionId: string }>
}) {
  const { sessionId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: session } = await supabase
    .from('sessions')
    .select('id, title')
    .eq('id', sessionId)
    .eq('user_id', user.id)
    .single()

  if (!session) notFound()

  const { data: messages } = await supabase
    .from('messages')
    .select('id, role, content, tool_calls')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true })

  return (
    <AppLayout>
      <ChatInterface
        sessionId={sessionId}
        initialMessages={messages ?? []}
        sessionTitle={session.title}
      />
    </AppLayout>
  )
}
