"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

type Tab = "nurses" | "facilities" | "jobs" | "applications" | "sales"

const statusLabel: Record<string, string> = {
  pending: "審査中",
  accepted: "採用確定",
  rejected: "不採用",
  cancelled: "キャンセル",
}

export default function AdminDashboard() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>("nurses")
  const [nurses, setNurses] = useState<any[]>([])
  const [facilities, setFacilities] = useState<any[]>([])
  const [jobStats, setJobStats] = useState<any[]>([])
  const [applications, setApplications] = useState<any[]>([])
  const [chatModal, setChatModal] = useState<{ applicationId: string; label: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAll()
  }, [])

  async function call(body: any) {
    const res = await fetch("/api/admin/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (res.status === 401) { router.push("/admin"); return null }
    return res.json()
  }

  async function fetchAll() {
    setLoading(true)
    const res = await fetch("/api/admin/dashboard")
    if (res.status === 401) { router.push("/admin"); return }
    const { nurses: nurseData, facilities: facilityData, jobs: jobData, regularJobs: regularJobData, facilityNames, applications: applicationData } = await res.json()

    setNurses(nurseData || [])
    setFacilities(facilityData || [])
    setApplications(applicationData || [])

    const fnMap: Record<string, string> = {}
    ;(facilityNames || []).forEach((f: any) => { fnMap[f.id] = f.facility_name })

    const fm: Record<string, any> = {}
    ;(jobData || []).forEach((job: any) => {
      const fid = job.facility_id
      const fname = fnMap[fid] || fid
      if (!fm[fid]) fm[fid] = { name: fname, jobs: 0, filledJobs: 0, applications: 0, regularJobs: 0, regularApplications: 0 }
      fm[fid].jobs += 1
      fm[fid].applications += (job.applications || []).length
      const acceptedCount = (job.applications || []).filter((a: any) => a.status === "accepted").length
      if (acceptedCount >= (job.required_count || 1)) fm[fid].filledJobs += 1
    })
    ;(regularJobData || []).forEach((job: any) => {
      const fid = job.facility_id
      const fname = fnMap[fid] || fid
      if (!fm[fid]) fm[fid] = { name: fname, jobs: 0, filledJobs: 0, applications: 0, regularJobs: 0, regularApplications: 0 }
      fm[fid].regularJobs += 1
      fm[fid].regularApplications += (job.applications || []).length
    })

    setJobStats(Object.values(fm))
    setLoading(false)
  }

  const tabs = [
    { key: "nurses", label: "看護師" },
    { key: "facilities", label: "施設・課金" },
    { key: "jobs", label: "求人・貢献度" },
    { key: "applications", label: "応募" },
    { key: "sales", label: "売上" },
  ]

  const th = { textAlign: "left" as const, padding: "10px 16px", background: "#1a1a1a", color: "#888", fontSize: "12px", borderBottom: "1px solid #2a2a2a" }
  const td = { padding: "12px 16px", borderBottom: "1px solid #1f1f1f", fontSize: "14px" }

  return (
    <div style={{ minHeight: "100vh", background: "#0f0f0f", color: "#e5e5e5", fontFamily: "'Noto Sans JP',sans-serif" }}>
      <div style={{ background: "#1a1a1a", borderBottom: "1px solid #2a2a2a", padding: "16px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ color: "#a78bfa", fontWeight: "700", fontSize: "16px" }}>IRODORI+ 管理画面</span>
        <button onClick={() => router.push("/admin/features")} style={{ background: "#E07070", border: "none", borderRadius: "6px", color: "#fff", padding: "6px 14px", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>📰 特集管理</button>
        <button onClick={async () => { await fetch("/api/admin-auth", { method: "DELETE" }); router.push("/admin") }} style={{ background: "none", border: "1px solid #2a2a2a", borderRadius: "6px", color: "#888", padding: "6px 14px", cursor: "pointer", fontSize: "13px" }}>ログアウト</button>
      </div>

      <div style={{ display: "flex", gap: "4px", padding: "24px 32px 0" }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key as Tab)}
            style={{ background: tab === t.key ? "#a78bfa" : "#1a1a1a", border: "1px solid " + (tab === t.key ? "#a78bfa" : "#2a2a2a"), borderRadius: "8px 8px 0 0", color: tab === t.key ? "#fff" : "#888", padding: "10px 20px", cursor: "pointer", fontSize: "13px", fontWeight: tab === t.key ? "600" : "400" }}>
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ padding: "24px 32px" }}>
        {loading ? (
          <div style={{ color: "#888", padding: "40px", textAlign: "center" }}>読み込み中...</div>
        ) : (
          <>
            {tab === "nurses" && (
              <div>
                <div style={{ color: "#888", fontSize: "13px", marginBottom: "16px" }}>
                  登録看護師数：<span style={{ color: "#a78bfa", fontWeight: "700" }}>{nurses.length}</span> 名
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>名前</th>
                      <th style={th}>状態</th>
                      <th style={th}>停止</th>
                      <th style={th}>削除</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nurses.map((n, i) => (
                      <tr key={i}>
                        <td style={td}>{n.name || "-"}</td>
                        <td style={td}>
                          <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: "20px", fontSize: "12px", background: n.is_suspended ? "#FEE2E2" : "#D1FAE5", color: n.is_suspended ? "#991B1B" : "#065F46" }}>
                            {n.is_suspended ? "停止中" : "有効"}
                          </span>
                        </td>
                        <td style={td}>
                          <button onClick={async () => {
                            if (!confirm((n.is_suspended ? "停止解除" : "停止") + "しますか？")) return
                            await call({ action: "toggle_nurse_suspend", id: n.id, suspended: !n.is_suspended })
                            fetchAll()
                          }} style={{ padding: "3px 10px", borderRadius: "6px", border: "none", background: n.is_suspended ? "#065F46" : "#991B1B", color: "#fff", fontSize: "12px", cursor: "pointer" }}>
                            {n.is_suspended ? "解除" : "停止"}
                          </button>
                        </td>
                        <td style={td}>
                          <button onClick={async () => {
                            if (!confirm("削除しますか？この操作は取り消せません")) return
                            await call({ action: "delete_nurse", id: n.id })
                            fetchAll()
                          }} style={{ padding: "3px 10px", borderRadius: "6px", border: "1px solid #fca5a5", background: "none", color: "#ef4444", fontSize: "12px", cursor: "pointer" }}>削除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "facilities" && (
              <div>
                <div style={{ color: "#888", fontSize: "13px", marginBottom: "16px" }}>
                  登録施設数：<span style={{ color: "#a78bfa", fontWeight: "700" }}>{facilities.length}</span> 施設
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>施設名</th>
                      <th style={th}>課金状況</th>
                      <th style={th}>常勤・パート</th>
                      <th style={th}>求人停止</th>
                      <th style={th}>削除</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facilities.map((f, i) => (
                      <tr key={i}>
                        <td style={td}>{f.facility_name || "-"}</td>
                        <td style={td}>
                          <select
                            value={f.plan_status === 'active' ? (f.subscription_plan || 'ume') : 'none'}
                            onChange={async (e) => {
                              await call({ action: "update_facility_plan", id: f.id, plan: e.target.value })
                              fetchAll()
                            }}
                            style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #a78bfa', background: '#1a1a1a', color: '#a78bfa', fontSize: '12px', cursor: 'pointer' }}
                          >
                            <option value="none">未契約</option>
                            <option value="campaign">キャンペーン（旧ライト）</option>
                            <option value="ume">ライト</option>
                            <option value="take">スタンダード</option>
                            <option value="matsu_monthly">プレミアム</option>
                          </select>
                        </td>
                        <td style={td}>
                          <button
                            onClick={async () => {
                              await call({ action: "toggle_allow_regular_jobs", id: f.id, value: !f.allow_regular_jobs })
                              fetchAll()
                            }}
                            style={{
                              padding: "3px 12px", borderRadius: "6px", fontSize: "12px", cursor: "pointer",
                              background: f.allow_regular_jobs ? "#065F46" : "#1a1a1a",
                              color: f.allow_regular_jobs ? "#fff" : "#888",
                              border: f.allow_regular_jobs ? "none" : "1px solid #2a2a2a",
                            }}
                          >
                            {f.allow_regular_jobs ? "許可中" : "制限中"}
                          </button>
                        </td>
                        <td style={td}>
                          <button onClick={async () => {
                            if (!confirm("この施設の全求人を強制停止しますか？")) return
                            await call({ action: "close_jobs_by_facility", facilityId: f.id })
                            alert("全求人を停止しました")
                          }} style={{ padding: "3px 10px", borderRadius: "6px", border: "1px solid #FCD34D", background: "none", color: "#F59E0B", fontSize: "12px", cursor: "pointer" }}>強制停止</button>
                        </td>
                        <td style={td}>
                          <button onClick={async () => {
                            if (!confirm("この施設を削除しますか？この操作は取り消せません")) return
                            await call({ action: "delete_facility", id: f.id })
                            fetchAll()
                          }} style={{ padding: "3px 10px", borderRadius: "6px", border: "1px solid #fca5a5", background: "none", color: "#ef4444", fontSize: "12px", cursor: "pointer" }}>削除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "jobs" && (
              <div>
                <div style={{ color: "#888", fontSize: "13px", marginBottom: "16px" }}>施設ごとの求人・採用充足率（単発・正社員）</div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>施設名</th>
                      <th style={th}>単発求人数</th>
                      <th style={th}>単発応募数</th>
                      <th style={th}>充足済み求人</th>
                      <th style={th}>充足率</th>
                      <th style={th}>正社員求人数</th>
                      <th style={th}>正社員応募数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobStats.map((s, i) => {
                      const rate = s.jobs > 0 ? Math.round((s.filledJobs / s.jobs) * 100) : 0
                      return (
                        <tr key={i}>
                          <td style={td}>{s.name}</td>
                          <td style={td}>{s.jobs}</td>
                          <td style={td}>{s.applications}</td>
                          <td style={td}>{s.filledJobs}</td>
                          <td style={td}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <div style={{ flex: 1, background: "#1a1a1a", borderRadius: "4px", height: "6px" }}>
                                <div style={{ width: rate + "%", background: rate === 100 ? "#34d399" : "#a78bfa", borderRadius: "4px", height: "6px" }} />
                              </div>
                              <span style={{ color: rate === 100 ? "#34d399" : "#a78bfa", fontSize: "12px", width: "36px" }}>{rate}%</span>
                            </div>
                          </td>
                          <td style={td}>{s.regularJobs || 0}</td>
                          <td style={td}>{s.regularApplications || 0}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "applications" && (
              <div>
                <div style={{ color: "#888", fontSize: "13px", marginBottom: "16px" }}>
                  応募件数：<span style={{ color: "#a78bfa", fontWeight: "700" }}>{applications.length}</span> 件（単発・正社員すべて）
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>日時</th>
                      <th style={th}>看護師</th>
                      <th style={th}>施設</th>
                      <th style={th}>求人</th>
                      <th style={th}>種別</th>
                      <th style={th}>状態</th>
                      <th style={th}>チャット</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.map((a, i) => (
                      <tr key={i}>
                        <td style={td}>{a.applied_at ? new Date(a.applied_at).toLocaleString("ja-JP") : "-"}</td>
                        <td style={td}>{a.nurse_name}</td>
                        <td style={td}>{a.facility_name}</td>
                        <td style={td}>{a.job_label}</td>
                        <td style={td}>{a.job_type === "regular" ? "正社員・パート" : "単発"}</td>
                        <td style={td}>
                          <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: "20px", fontSize: "12px", background: a.status === "accepted" ? "#D1FAE5" : a.status === "rejected" ? "#FEE2E2" : "#1a1a1a", color: a.status === "accepted" ? "#065F46" : a.status === "rejected" ? "#991B1B" : "#888" }}>
                            {statusLabel[a.status] ?? a.status}
                          </span>
                        </td>
                        <td style={td}>
                          <button onClick={() => setChatModal({ applicationId: a.id, label: `${a.nurse_name} ⇄ ${a.facility_name}` })}
                            style={{ padding: "3px 10px", borderRadius: "6px", border: "1px solid #a78bfa", background: "none", color: "#a78bfa", fontSize: "12px", cursor: "pointer" }}>見る</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "sales" && <SalesTab facilities={facilities} />}
          </>
        )}
      </div>

      {chatModal && <ChatModal applicationId={chatModal.applicationId} label={chatModal.label} onClose={() => setChatModal(null)} call={call} />}
    </div>
  )
}

function ChatModal({ applicationId, label, onClose, call }: { applicationId: string; label: string; onClose: () => void; call: (body: any) => Promise<any> }) {
  const [messages, setMessages] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    call({ action: "get_messages", applicationId }).then((res) => {
      setMessages(res?.messages || [])
      setLoading(false)
    })
  }, [applicationId])

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: "12px", width: "600px", maxHeight: "80vh", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #2a2a2a", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: "#e5e5e5", fontWeight: "600", fontSize: "14px" }}>{label}</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#888", fontSize: "18px", cursor: "pointer" }}>×</button>
        </div>
        <div style={{ padding: "16px 20px", overflowY: "auto", flex: 1 }}>
          {loading ? (
            <div style={{ color: "#888", textAlign: "center", padding: "20px" }}>読み込み中...</div>
          ) : messages.length === 0 ? (
            <div style={{ color: "#888", textAlign: "center", padding: "20px" }}>まだメッセージはありません</div>
          ) : (
            messages.map((m, i) => (
              <div key={i} style={{ marginBottom: "12px", display: "flex", justifyContent: m.sender === "facility" ? "flex-end" : "flex-start" }}>
                <div style={{ maxWidth: "75%" }}>
                  <div style={{ fontSize: "11px", color: "#666", marginBottom: "2px", textAlign: m.sender === "facility" ? "right" : "left" }}>
                    {m.sender === "facility" ? "施設" : m.sender === "nurse" ? "看護師" : "不明"}　{new Date(m.created_at).toLocaleString("ja-JP")}
                  </div>
                  <div style={{ background: m.sender === "facility" ? "#a78bfa" : "#2a2a2a", color: m.sender === "facility" ? "#fff" : "#e5e5e5", padding: "8px 12px", borderRadius: "10px", fontSize: "13px", whiteSpace: "pre-wrap" }}>
                    {m.body || (m.image_url ? "📷 画像" : "")}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

function SalesTab({ facilities }: { facilities: any[] }) {
  const [sales, setSales] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/api/admin/sales")
      .then(r => r.json())
      .then(d => { setSales(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  if (loading) return <div style={{ color: "#888", padding: "40px", textAlign: "center" }}>Stripeデータ取得中...</div>

  const activeCount = sales?.activeSubscriptions ?? 0
  const mrr = facilities.filter(f => f.plan_status === "active" && f.id !== "2f22fea3-4f1f-4fac-9053-1f8d4b14f523" && f.id !== "b73dabe5-71a3-4b44-b18c-b73ff5678386").reduce((sum, f) => { const prices: Record<string, number> = { campaign: 11000, ume: 11000, take: 29800, matsu_monthly: 39800 }; return sum + (prices[f.subscription_plan] ?? 0) }, 0)

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "16px", marginBottom: "32px" }}>
        {[
          { label: "課金中施設", value: activeCount + " 施設", color: "#a78bfa" },
          { label: "MRR（月次売上）", value: "¥" + mrr.toLocaleString(), color: "#34d399" },
          { label: "登録施設総数", value: facilities.length + " 施設", color: "#60a5fa" },
        ].map((card, i) => (
          <div key={i} style={{ background: "#1a1a1a", border: "1px solid #2a2a2a", borderRadius: "10px", padding: "20px 24px" }}>
            <div style={{ color: "#888", fontSize: "12px", marginBottom: "8px" }}>{card.label}</div>
            <div style={{ color: card.color, fontSize: "24px", fontWeight: "700" }}>{card.value}</div>
          </div>
        ))}
      </div>
      <div style={{ color: "#555", fontSize: "12px" }}>※ MRRは課金中施設数 × ¥10,000で算出。Stripe本番切り替え後に正確な数値が反映されます。</div>
    </div>
  )
}
