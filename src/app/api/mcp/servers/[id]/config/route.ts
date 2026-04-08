import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/credentials'

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth
  const { id } = await params

  const body = await req.json()
  const { name, command, args, env, enabled } = body

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const updates: Record<string, unknown> = {}
  if (name !== undefined) updates.name = name
  if (command !== undefined) updates.command = command
  if (args !== undefined) updates.args = args
  if (enabled !== undefined) updates.enabled = enabled
  if (env !== undefined) {
    updates.env_encrypted =
      Object.keys(env).length > 0 ? encrypt(JSON.stringify(env), encryptionKey) : null
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .update(updates)
    .eq('id', id)
    .eq('user_id', userId)
    .select('id, name, command, args, enabled')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ server: data })
}
