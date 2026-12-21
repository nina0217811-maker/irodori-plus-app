import { NextRequest, NextResponse } from "next/server"
import { requireAdmin } from "@/lib/adminGuard"

// 管理画面から、月初を待たずに「求人まとめ」LINE再送信を手動で1回だけ実行するための窓口。
// 実処理は /api/cron/resend-jobs にそのまま委譲する（ロジックの二重管理を避けるため）。
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied

  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 })
  }

  const res = await fetch(`${req.nextUrl.origin}/api/cron/resend-jobs`, {
    method: "GET",
    headers: { Authorization: `Bearer ${secret}` },
  })

  const data = await res.json().catch(() => ({}))
  return NextResponse.json(data, { status: res.status })
}
