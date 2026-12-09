import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { authUser } from '@/lib/apiAuth'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-04-22.dahlia' as any,
})

const PLANS: Record<string, { price: string; mode: 'subscription' | 'payment'; label: string }> = {
  campaign: {
    price: 'price_1TSeEmHSLOWxbHz4fHVfdUHh',
    mode: 'subscription',
    label: 'キャンペーンプラン ¥11,000/月',
  },
  ume: {
    price: 'price_1TSeEmHSLOWxbHz4fHVfdUHh',
    mode: 'subscription',
    label: '梅プラン ¥11,000/月',
  },
  take: {
    price: 'price_1ThowJHSLOWxbHz4nPq7d3vt',
    mode: 'subscription',
    label: '竹プラン ¥29,800/月',
  },
  matsu_monthly: {
    price: 'price_1ThqD1HSLOWxbHz4476rURvZ',
    mode: 'subscription',
    label: '松プラン 月額 ¥39,800/月',
  },
  matsu_initial: {
    price: 'price_1ThoveHSLOWxbHz4xDnGeGdp',
    mode: 'payment',
    label: '松プラン 初期費用 ¥66,000',
  },
}

export async function POST(req: NextRequest) {
  try {
    const me = await authUser(req)
    if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const { plan = 'ume' } = await req.json()
    const facilityId = me.id
    const email = me.email
    const { data: fac } = await createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    ).from('facilities').select('facility_name').eq('id', me.id).maybeSingle()
    if (!fac) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    const facilityName = fac.facility_name ?? ''

    const selectedPlan = PLANS[plan]
    if (!selectedPlan) {
      return NextResponse.json({ error: '無効なプランです' }, { status: 400 })
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: selectedPlan.mode,
      customer_email: email,
      line_items: [
        {
          price: selectedPlan.price,
          quantity: 1,
        },
      ],
      metadata: {
        facilityId,
        facilityName,
        plan,
      },
      success_url: `${process.env.NEXT_PUBLIC_BASE_URL}/subscribe/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard`,
    })

    return NextResponse.json({ url: session.url })
  } catch (error: any) {
    console.error('Stripe error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
