import { NextRequest, NextResponse } from "next/server"
import { requireAdmin, adminSupabase } from "@/lib/adminGuard"

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const { data: nurseData } = await supabase.from("nurse_profiles").select("id,name,is_suspended")
  const { data: facilityData } = await supabase.from("facilities").select("id,facility_name,plan_status,is_subscribed,subscription_plan,allow_regular_jobs")
  const { data: jobRows } = await supabase.from("jobs").select("id,facility_id,status,required_count")
  const { data: regularJobRows } = await supabase.from("regular_jobs").select("id,facility_id,status")
  // applications.job_id no longer has a DB-level FK to a single table (it can point at
  // either jobs or regular_jobs, disambiguated by job_type), so PostgREST can't auto-embed
  // it anymore -- fetch separately and merge in JS instead.
  const { data: appRows } = await supabase.from("applications").select("id,status,job_id,job_type,nurse_id,applied_at")

  const jobData = (jobRows || []).map((j: any) => ({
    ...j,
    applications: (appRows || []).filter((a: any) => a.job_type === "spot" && a.job_id === j.id).map((a: any) => ({ id: a.id, status: a.status })),
  }))
  const regularJobData = (regularJobRows || []).map((j: any) => ({
    ...j,
    applications: (appRows || []).filter((a: any) => a.job_type === "regular" && a.job_id === j.id).map((a: any) => ({ id: a.id, status: a.status })),
  }))

  const facilityIds = [...new Set([
    ...jobData.map((j: any) => j.facility_id),
    ...regularJobData.map((j: any) => j.facility_id),
  ])]
  const { data: facilityNames } = facilityIds.length
    ? await supabase.from("facilities").select("id,facility_name").in("id", facilityIds)
    : { data: [] as any[] }

  // 応募一覧（単発・正社員を問わず、ステータス・日時つきでまとめる）
  const spotJobIds = (jobRows || []).map((j: any) => j.id)
  const regularJobIds = (regularJobRows || []).map((j: any) => j.id)
  const { data: spotJobDetails } = spotJobIds.length
    ? await supabase.from("jobs").select("id,work_date,time_from,time_to,facility_id").in("id", spotJobIds)
    : { data: [] as any[] }
  const { data: regularJobDetails } = regularJobIds.length
    ? await supabase.from("regular_jobs").select("id,title,facility_id").in("id", regularJobIds)
    : { data: [] as any[] }
  const nurseIds = [...new Set((appRows || []).map((a: any) => a.nurse_id))]
  const { data: nurseNames } = nurseIds.length
    ? await supabase.from("nurse_profiles").select("id,name").in("id", nurseIds)
    : { data: [] as any[] }

  const spotJobMap: Record<string, any> = {}
  ;(spotJobDetails || []).forEach((j: any) => { spotJobMap[j.id] = j })
  const regularJobMap: Record<string, any> = {}
  ;(regularJobDetails || []).forEach((j: any) => { regularJobMap[j.id] = j })
  const nurseNameMap: Record<string, string> = {}
  ;(nurseNames || []).forEach((n: any) => { nurseNameMap[n.id] = n.name })
  const facilityNameMap: Record<string, string> = {}
  ;(facilityNames || []).forEach((f: any) => { facilityNameMap[f.id] = f.facility_name })

  const applications = (appRows || []).map((a: any) => {
    const isRegular = a.job_type === "regular"
    const job = isRegular ? regularJobMap[a.job_id] : spotJobMap[a.job_id]
    const facilityId = job?.facility_id
    const jobLabel = isRegular
      ? (job?.title ?? "(求人削除済み)")
      : (job ? `${job.work_date} ${job.time_from}〜${job.time_to}` : "(求人削除済み)")
    return {
      id: a.id,
      job_type: a.job_type,
      status: a.status,
      applied_at: a.applied_at ?? a.created_at ?? null,
      nurse_id: a.nurse_id,
      nurse_name: nurseNameMap[a.nurse_id] ?? "(不明)",
      facility_id: facilityId,
      facility_name: facilityId ? (facilityNameMap[facilityId] ?? "(不明)") : "(不明)",
      job_label: jobLabel,
    }
  }).sort((a: any, b: any) => (b.applied_at ?? "").localeCompare(a.applied_at ?? ""))

  return NextResponse.json({
    nurses: nurseData || [],
    facilities: facilityData || [],
    jobs: jobData,
    regularJobs: regularJobData,
    facilityNames: facilityNames || [],
    applications,
  })
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()
  const body = await req.json()
  const { action } = body

  switch (action) {
    case "get_messages": {
      const { applicationId } = body
      const { data: app } = await supabase.from("applications").select("nurse_id, job_id, job_type").eq("id", applicationId).maybeSingle()
      if (!app) return NextResponse.json({ error: "not found" }, { status: 404 })

      const facilityId = app.job_type === "regular"
        ? (await supabase.from("regular_jobs").select("facility_id").eq("id", app.job_id).maybeSingle()).data?.facility_id
        : (await supabase.from("jobs").select("facility_id").eq("id", app.job_id).maybeSingle()).data?.facility_id

      const { data: messages } = await supabase
        .from("messages")
        .select("id, sender_id, body, image_url, created_at")
        .eq("application_id", applicationId)
        .order("created_at", { ascending: true })

      const labeled = (messages || []).map((m: any) => ({
        ...m,
        sender: m.sender_id === app.nurse_id ? "nurse" : m.sender_id === facilityId ? "facility" : "unknown",
      }))

      return NextResponse.json({ messages: labeled })
    }
    case "toggle_nurse_suspend": {
      const { id, suspended } = body
      await supabase.from("nurse_profiles").update({ is_suspended: suspended }).eq("id", id)
      return NextResponse.json({ ok: true })
    }
    case "delete_nurse": {
      const { id } = body
      await supabase.from("nurse_profiles").delete().eq("id", id)
      await supabase.auth.admin.deleteUser(id)
      return NextResponse.json({ ok: true })
    }
    case "update_facility_plan": {
      const { id, plan } = body
      if (plan === "none") {
        await supabase.from("facilities").update({ plan_status: "inactive", is_subscribed: false, subscription_plan: null }).eq("id", id)
      } else {
        await supabase.from("facilities").update({ plan_status: "active", is_subscribed: true, subscription_plan: plan }).eq("id", id)
      }
      return NextResponse.json({ ok: true })
    }
    case "toggle_allow_regular_jobs": {
      const { id, value } = body
      await supabase.from("facilities").update({ allow_regular_jobs: value }).eq("id", id)
      return NextResponse.json({ ok: true })
    }
    case "close_jobs_by_facility": {
      const { facilityId } = body
      await supabase.from("jobs").update({ status: "closed" }).eq("facility_id", facilityId)
      return NextResponse.json({ ok: true })
    }
    case "delete_facility": {
      const { id } = body
      await supabase.from("jobs").delete().eq("facility_id", id)
      await supabase.from("facilities").delete().eq("id", id)
      await supabase.auth.admin.deleteUser(id)
      return NextResponse.json({ ok: true })
    }
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 })
  }
}
