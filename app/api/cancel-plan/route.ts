import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { Resend } from 'resend'
import { createClient } from '@supabase/supabase-js'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-04-22.dahlia' as any,
})
const resend = new Resend(process.env.RESEND_API_KEY)

const esc = (s: string) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

// 解約申請: ログイン中の施設本人だけが、自分の契約について申請できる。
// Stripe契約があれば「期間終了時に解約」に設定し、いずれの場合も運営へメールで通知する。
export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    const { data: userData, error: userErr } = await admin.auth.getUser(token)
    if (userErr || !userData?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const user = userData.user

    const { reason, detail } = await req.json()
    if (!reason) return NextResponse.json({ error: 'reason required' }, { status: 400 })

    const { data: facility } = await admin
      .from('facilities')
      .select('id, facility_name, stripe_subscription_id')
      .eq('id', user.id)
      .maybeSingle()
    if (!facility) return NextResponse.json({ error: 'facility not found' }, { status: 404 })

    let stripeHandled = false
    if (facility.stripe_subscription_id) {
      await stripe.subscriptions.update(facility.stripe_subscription_id, { cancel_at_period_end: true })
      stripeHandled = true
    }

    await resend.emails.send({
      from: 'irodori+ <info@irodori0305.jp>',
      to: 'info@irodori0305.jp',
      subject: `【解約申請】${facility.facility_name ?? '(施設名なし)'}`,
      html: `
        <p>施設から解約申請がありました。</p>
        <p>施設名: ${esc(facility.facility_name)}<br>
        施設ID: ${esc(facility.id)}<br>
        登録メール: ${esc(user.email ?? '')}<br>
        理由: ${esc(reason)}<br>
        詳細: ${esc(detail || 'なし')}</p>
        <p>${stripeHandled
          ? 'Stripe側は「期間終了時に解約」に設定済みです。'
          : 'Stripe契約がありません（手動で有効化された施設）。管理画面からプランを変更してください。'}</p>
      `,
    })

    return NextResponse.json({ ok: true, stripeHandled })
  } catch (error: any) {
    console.error('cancel-plan error:', error)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
