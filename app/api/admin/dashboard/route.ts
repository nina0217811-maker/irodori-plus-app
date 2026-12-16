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
  const { data: appRows } = await supabase.from("applications").select("id,status,job_id,job_type")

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

  return NextResponse.json({
    nurses: nurseData || [],
    facilities: facilityData || [],
    jobs: jobData,
    regularJobs: regularJobData,
    facilityNames: facilityNames || [],
  })
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()
  const body = await req.json()
  const { action } = body

  switch (action) {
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
