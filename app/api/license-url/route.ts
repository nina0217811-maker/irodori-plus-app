import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authUser } from '@/lib/apiAuth'

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// 免許証の閲覧用URL(5分で失効)を返す。
// 見られるのは「本人」か「その看護師が応募した求人を持つ施設」だけ。
export async function POST(req: NextRequest) {
  try {
    const me = await authUser(req)
    if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const { nurseId } = await req.json()
    if (!nurseId) return NextResponse.json({ error: 'nurseId required' }, { status: 400 })

    if (me.id !== nurseId) {
      const { data: apps } = await admin
        .from('applications')
        .select('job_id, job_type')
        .eq('nurse_id', nurseId)
      const spotJobIds = (apps ?? []).filter((a: any) => a.job_type !== 'regular').map((a: any) => a.job_id)
      const regularJobIds = (apps ?? []).filter((a: any) => a.job_type === 'regular').map((a: any) => a.job_id)
      let allowed = false
      if (spotJobIds.length > 0) {
        const { data: jobs } = await admin
          .from('jobs')
          .select('id')
          .in('id', spotJobIds)
          .eq('facility_id', me.id)
          .limit(1)
        allowed = (jobs ?? []).length > 0
      }
      if (!allowed && regularJobIds.length > 0) {
        const { data: rJobs } = await admin
          .from('regular_jobs')
          .select('id')
          .in('id', regularJobIds)
          .eq('facility_id', me.id)
          .limit(1)
        allowed = (rJobs ?? []).length > 0
      }
      if (!allowed) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }

    const { data: np } = await admin.from('nurse_profiles').select('license_url').eq('id', nurseId).maybeSingle()
    // 保存されているURLからバケット内のパスを取り出す(例: <nurseId>/license.jpg)
    const m = np?.license_url?.match(/\/licenses\/([^?]+)/)
    if (!m) return NextResponse.json({ error: 'not found' }, { status: 404 })

    const { data, error } = await admin.storage.from('licenses').createSignedUrl(decodeURIComponent(m[1]), 300)
    if (error || !data?.signedUrl) return NextResponse.json({ error: 'not found' }, { status: 404 })

    return NextResponse.json({ url: data.signedUrl })
  } catch (e) {
    console.error('license-url error:', e)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
