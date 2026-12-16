import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authUser } from '@/lib/apiAuth'

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// そのチャット(application)の画像だけを、当事者(看護師本人・応募先施設)に1時間有効なURLで返す。
// サーバー側(service role)で署名するので、クライアント側のRLS判定に左右されない。
export async function POST(req: NextRequest) {
  try {
    const me = await authUser(req)
    if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const { applicationId } = await req.json()
    if (!applicationId) return NextResponse.json({ error: 'applicationId required' }, { status: 400 })

    const { data: app } = await admin.from('applications').select('nurse_id, job_id, job_type').eq('id', applicationId).maybeSingle()
    if (!app) return NextResponse.json({ error: 'not found' }, { status: 404 })
    const { data: job } = app.job_type === 'regular'
      ? await admin.from('regular_jobs').select('facility_id').eq('id', app.job_id).maybeSingle()
      : await admin.from('jobs').select('facility_id').eq('id', app.job_id).maybeSingle()
    if (me.id !== app.nurse_id && me.id !== job?.facility_id) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }

    const { data: messages } = await admin
      .from('messages')
      .select('image_url')
      .eq('application_id', applicationId)
      .not('image_url', 'is', null)

    const paths = (messages ?? [])
      .map((m: any) => {
        const match = m.image_url?.match(/\/chat-images\/([^?]+)/)
        return match ? decodeURIComponent(match[1]) : null
      })
      .filter((p: string | null): p is string => !!p)

    if (paths.length === 0) return NextResponse.json({ urls: {} })

    const { data: signed, error } = await admin.storage.from('chat-images').createSignedUrls(paths, 3600)
    if (error) {
      console.error('chat-image-url signing error:', error)
      return NextResponse.json({ error: 'signing failed' }, { status: 500 })
    }

    const urls: Record<string, string> = {}
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urls[s.path] = s.signedUrl
      else if (s.error) console.error('chat-image-url per-path error:', s.path, s.error)
    }
    return NextResponse.json({ urls })
  } catch (e) {
    console.error('chat-image-url error:', e)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
