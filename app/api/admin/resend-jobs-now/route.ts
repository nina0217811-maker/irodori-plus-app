import { NextRequest, NextResponse } from "next/server"
import { requireAdmin, adminSupabase } from "@/lib/adminGuard"
import { buildJobsBroadcastMessage } from "@/lib/jobsBroadcastMessage"

// 管理画面から、月初を待たずに「求人まとめ」LINE再送信を手動で実行するための窓口。
// GET: 管理者が選べるように、募集中の求人一覧を返す。
// POST: 選ばれた求人だけをまとめてLINEで一斉送信する。
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const today = new Date().toISOString().slice(0, 10)

  const { data: spotJobs } = await supabase
    .from("jobs")
    .select("id, work_date, time_from, time_to, facility_type, wage_amount, wage_type")
    .eq("status", "open")
    .gte("work_date", today)
    .order("work_date", { ascending: true })

  const { data: regularJobs } = await supabase
    .from("regular_jobs")
    .select("id, title, employment_type, salary_type, salary_amount, location")
    .eq("status", "open")
    .order("created_at", { ascending: true })

  return NextResponse.json({ spotJobs: spotJobs ?? [], regularJobs: regularJobs ?? [] })
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const { spotJobIds, regularJobIds } = await req.json().catch(() => ({ spotJobIds: [], regularJobIds: [] }))
  const spotIds: string[] = Array.isArray(spotJobIds) ? spotJobIds : []
  const regularIds: string[] = Array.isArray(regularJobIds) ? regularJobIds : []

  if (spotIds.length === 0 && regularIds.length === 0) {
    return NextResponse.json({ success: true, sent: false, reason: "no jobs selected" })
  }

  const { data: spotJobs } = spotIds.length
    ? await supabase
        .from("jobs")
        .select("id, work_date, time_from, time_to, facility_type, wage_amount, wage_type")
        .in("id", spotIds)
        .order("work_date", { ascending: true })
    : { data: [] as any[] }

  const { data: regularJobs } = regularIds.length
    ? await supabase
        .from("regular_jobs")
        .select("id, title, employment_type, salary_type, salary_amount, location")
        .in("id", regularIds)
        .order("created_at", { ascending: true })
    : { data: [] as any[] }

  const spotCount = spotJobs?.length ?? 0
  const regularCount = regularJobs?.length ?? 0

  if (spotCount === 0 && regularCount === 0) {
    return NextResponse.json({ success: true, sent: false, reason: "selected jobs not found" })
  }

  const body = buildJobsBroadcastMessage(spotJobs ?? [], regularJobs ?? [])

  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN
  const lineRes = await fetch("https://api.line.me/v2/bot/message/broadcast", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ messages: [{ type: "text", text: body }] }),
  })

  if (!lineRes.ok) {
    const error = await lineRes.json().catch(() => ({}))
    return NextResponse.json({ error }, { status: 500 })
  }

  return NextResponse.json({ success: true, sent: true, spotCount, regularCount, message: body })
}
