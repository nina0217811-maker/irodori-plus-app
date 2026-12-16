import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
const resend = new Resend(process.env.RESEND_API_KEY)

// 応募から48時間以上「審査中」のまま放置されている施設にリマインドメールを送る。
// 初回は48時間経過時点、以降は前回リマインドから7日経っても審査中のままなら繰り返し送信する（最大3回まで）。
const MAX_REMINDERS = 3

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const firstThreshold = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    const repeatThreshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

    const { data: apps } = await supabase
      .from('applications')
      .select('id, nurse_id, job_id, job_type, applied_at, reminded_at, reminder_count')
      .eq('status', 'pending')
      .lt('reminder_count', MAX_REMINDERS)
      .lte('applied_at', firstThreshold)
      .or(`reminded_at.is.null,reminded_at.lte.${repeatThreshold}`)

    if (!apps || apps.length === 0) return NextResponse.json({ success: true, reminded: 0 })

    const spotJobIds = apps.filter((a: any) => a.job_type !== 'regular').map((a: any) => a.job_id)
    const regularJobIds = apps.filter((a: any) => a.job_type === 'regular').map((a: any) => a.job_id)

    const spotJobMap: Record<string, any> = {}
    const regularJobMap: Record<string, any> = {}

    if (spotJobIds.length > 0) {
      const { data: spotJobs } = await supabase.from('jobs').select('id, work_date, time_from, time_to, facility_id').in('id', spotJobIds)
      spotJobs?.forEach((j: any) => { spotJobMap[j.id] = j })
    }
    if (regularJobIds.length > 0) {
      const { data: regularJobs } = await supabase.from('regular_jobs').select('id, title, facility_id').in('id', regularJobIds)
      regularJobs?.forEach((j: any) => { regularJobMap[j.id] = j })
    }

    let reminded = 0
    const remindedIds: string[] = []

    for (const app of apps) {
      const isRegular = app.job_type === 'regular'
      const job = isRegular ? regularJobMap[app.job_id] : spotJobMap[app.job_id]
      if (!job?.facility_id) continue

      const { data: facilityAuth } = await supabase.auth.admin.getUserById(job.facility_id)
      if (!facilityAuth?.user?.email) continue

      const { data: nurseProfile } = await supabase.from('nurse_profiles').select('name').eq('id', app.nurse_id).maybeSingle()
      const nurseName = nurseProfile?.name ?? '看護師'
      const jobLabel = isRegular ? (job.title ?? '求人') : `${job.work_date} ${job.time_from}〜${job.time_to}`
      const waitingDays = Math.floor((Date.now() - new Date(app.applied_at).getTime()) / (24 * 60 * 60 * 1000))

      await resend.emails.send({
        from: 'irodori+ <no-reply@irodori0305.jp>',
        to: facilityAuth.user.email,
        subject: `【irodori+】${nurseName}さんの応募への返信をお願いします`,
        html: `<div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1A2235;"><div style="background: linear-gradient(135deg, #E07070, #C0727A); padding: 24px; border-radius: 12px 12px 0 0;"><h2 style="color: #fff; margin: 0;">⏳ 応募への返信がまだです</h2></div><div style="background: #fff; padding: 24px; border: 1px solid #EDE0E0; border-top: none; border-radius: 0 0 12px 12px;"><p>${nurseName}さんから応募があってから${waitingDays}日が経ちましたが、まだ採用・不採用の返信がありません。</p><div style="background: #FBF7F7; border-radius: 8px; padding: 16px; margin: 16px 0;"><div>🏥 求人：${jobLabel}</div></div><p>返信が遅れるほど、他の求人に流れてしまう可能性が高くなります。早めのご確認をお願いします。</p><a href="https://irodori0305.jp/dashboard" style="display: inline-block; padding: 12px 24px; background: #E07070; color: #fff; border-radius: 8px; text-decoration: none; font-weight: bold;">応募を確認する</a></div></div>`,
      })

      await supabase.from('applications').update({ reminded_at: new Date().toISOString(), reminder_count: (app.reminder_count ?? 0) + 1 }).eq('id', app.id)

      reminded++
      remindedIds.push(app.id)
    }

    return NextResponse.json({ success: true, reminded })
  } catch (error: any) {
    console.error('Cron error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
