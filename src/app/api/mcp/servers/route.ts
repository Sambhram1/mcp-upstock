import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-middleware'
import { createClient } from '@/lib/supabase/server'
import { encrypt } from '@/lib/credentials'

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .select('id, name, command, args, enabled, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ servers: data })
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const body = await req.json()
  const { name, command, args = [], env = {} } = body

  if (!name || !command) {
    return NextResponse.json({ error: 'name and command are required' }, { status: 400 })
  }

  const encryptionKey = process.env.CREDENTIAL_ENCRYPTION_KEY!
  const env_encrypted =
    Object.keys(env).length > 0 ? encrypt(JSON.stringify(env), encryptionKey) : null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('mcp_servers')
    .insert({ user_id: userId, name, command, args, env_encrypted })
    .select('id, name, command, args, enabled, created_at')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ server: data }, { status: 201 })
}
