import { NextRequest, NextResponse } from "next/server"
import { requireAdmin, adminSupabase } from "@/lib/adminGuard"

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const { data: f } = await supabase.from("features").select("*").order("created_at", { ascending: false })
  const { data: fac } = await supabase.from("facilities").select("id, facility_name")

  return NextResponse.json({ features: f || [], facilities: fac || [] })
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const contentType = req.headers.get("content-type") || ""

  // 画像アップロードは multipart/form-data
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData()
    const file = form.get("file") as File | null
    if (!file) return NextResponse.json({ error: "file required" }, { status: 400 })
    const ext = file.name.split(".").pop()
    const fileName = `${Date.now()}.${ext}`
    const buf = Buffer.from(await file.arrayBuffer())
    const { error } = await supabase.storage.from("features").upload(fileName, buf, {
      upsert: true,
      contentType: file.type || undefined,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const { data } = supabase.storage.from("features").getPublicUrl(fileName)
    return NextResponse.json({ url: data.publicUrl })
  }

  const body = await req.json()
  const { action } = body

  switch (action) {
    case "list_jobs_for_facility": {
      const { facilityId } = body
      const { data: jobs } = await supabase.from("jobs").select("id, work_date, time_from, time_to, wage_amount").eq("facility_id", facilityId).eq("status", "open").order("work_date")
      const { data: rJobs } = await supabase.from("regular_jobs").select("id, title, salary_type, salary_amount").eq("facility_id", facilityId).eq("status", "open")
      return NextResponse.json({ jobs: jobs ?? [], regularJobs: rJobs ?? [] })
    }
    case "save": {
      const { isNew, id, payload } = body
      const cleanPayload = { ...payload }
      if (cleanPayload.publish_at) {
        cleanPayload.publish_at = new Date(cleanPayload.publish_at).toISOString()
      }
      if (isNew) {
        await supabase.from("features").insert(cleanPayload)
      } else {
        await supabase.from("features").update(cleanPayload).eq("id", id)
      }
      return NextResponse.json({ ok: true })
    }
    case "delete": {
      const { id } = body
      await supabase.from("features").delete().eq("id", id)
      return NextResponse.json({ ok: true })
    }
    case "toggle_publish": {
      const { id, published, facilityId, title, lineCatch } = body
      await supabase.from("features").update({ published }).eq("id", id)
      if (published) {
        const { data: facilityData } = await supabase.from("facilities").select("facility_name, facility_type").eq("id", facilityId).single()
        await fetch(`${req.nextUrl.origin}/api/line-notify`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${process.env.CRON_SECRET}` },
          body: JSON.stringify({
            message: `🌸 沖縄の施設特集、公開しました\n\n📰 ${title}\n\n${lineCatch ? `「${lineCatch}...」\n\nこの続きは特集ページで👇` : "詳しくはこちら👇"}\nhttps://irodori0305.jp/features/${id}`,
          }),
        })
        return NextResponse.json({ ok: true, facility: facilityData })
      }
      return NextResponse.json({ ok: true })
    }
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 })
  }
}
