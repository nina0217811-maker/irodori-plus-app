import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Authorization: Bearer <supabaseアクセストークン> からログイン中ユーザーを返す。無効ならnull。
export async function authUser(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) return null
  return data.user
}

// そのユーザーが施設アカウント(facilitiesに行がある)か
export async function isFacilityUser(userId: string) {
  const { data } = await admin.from('facilities').select('id').eq('id', userId).maybeSingle()
  return !!data
}
