import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function isAuthorized(req: NextRequest): Promise<boolean> {
  // 内部（cron・管理画面）からの呼び出し
  const authHeader = req.headers.get('authorization')
  if (authHeader === `Bearer ${process.env.CRON_SECRET}`) return true

  // ログイン済みユーザー（施設・看護師）からの呼び出し
  const userToken = req.headers.get('x-user-token')
  if (!userToken) return false
  const { data, error } = await supabase.auth.getUser(userToken)
  return !error && !!data?.user
}

export async function POST(req: NextRequest) {
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const { message } = await req.json()

    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN

    const res = await fetch('https://api.line.me/v2/bot/message/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        messages: [
          {
            type: 'text',
            text: message,
          },
        ],
      }),
    })

    if (!res.ok) {
      const error = await res.json()
      console.error('LINE error:', error)
      return NextResponse.json({ error }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('LINE notify error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
