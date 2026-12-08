import { NextRequest, NextResponse } from "next/server"
import { requireAdmin, adminSupabase } from "@/lib/adminGuard"

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req)
  if (denied) return denied
  const supabase = adminSupabase()

  const { data: nurseData } = await supabase.from("nurse_profiles").select("id,name,is_suspended")
  const { data: facilityData } = await supabase.from("facilities").select("id,facility_name,plan_status,is_subscribed,subscription_plan,allow_regular_jobs")
  const { data: jobData } = await supabase.from("jobs").select("id,facility_id,status,required_count,applications(id,status)")

  const facilityIds = [...new Set((jobData || []).map((j: any) => j.facility_id))]
  const { data: facilityNames } = facilityIds.length
    ? await supabase.from("facilities").select("id,facility_name").in("id", facilityIds)
    : { data: [] as any[] }

  return NextResponse.json({
    nurses: nurseData || [],
    facilities: facilityData || [],
    jobs: jobData || [],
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
