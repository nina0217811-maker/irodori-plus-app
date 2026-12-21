import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { buildJobsBroadcastMessage } from '@/lib/jobsBroadcastMessage'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// 毎月1日に、掲載中の求人をまとめてLINEで再通知する。
// 単発求人は status が open でも勤務日が過ぎたまま放置されているケースがあるため、
// 当日以降の勤務日のものだけを対象にする。常勤・パートは status open のみで判定。
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const today = new Date().toISOString().slice(0, 10)

    const { data: spotJobs } = await supabase
      .from('jobs')
      .select('id, work_date, time_from, time_to, facility_type, wage_amount, wage_type')
      .eq('status', 'open')
      .gte('work_date', today)
      .order('work_date', { ascending: true })

    const { data: regularJobs } = await supabase
      .from('regular_jobs')
      .select('id, title, employment_type, salary_type, salary_amount, location')
      .eq('status', 'open')
      .order('created_at', { ascending: true })

    const spotCount = spotJobs?.length ?? 0
    const regularCount = regularJobs?.length ?? 0

    if (spotCount === 0 && regularCount === 0) {
      return NextResponse.json({ success: true, sent: false, reason: 'no active jobs' })
    }

    const body = buildJobsBroadcastMessage(spotJobs ?? [], regularJobs ?? [])

    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN
    const res = await fetch('https://api.line.me/v2/bot/message/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ messages: [{ type: 'text', text: body }] }),
    })

    if (!res.ok) {
      const error = await res.json()
      console.error('LINE broadcast error:', error)
      return NextResponse.json({ error }, { status: 500 })
    }

    return NextResponse.json({ success: true, sent: true, spotCount, regularCount })
  } catch (error: any) {
    console.error('Cron error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
