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

// 色・余白・文字サイズをここに集約。サイト本体のコーラル(#E07070)を踏襲し、
// 管理画面だけ別系統のダーク×紫にならないよう揃えている。
const c = {
  bg: "#FAF6F3",
  surface: "#FFFFFF",
  border: "#E8DEDC",
  borderSoft: "#F1E9E7",
  text: "#2B2420",
  textMuted: "#6E615B",
  accent: "#E07070",
  accentDark: "#C45A5A",
  accentSoft: "#FBF0EF",
  success: "#1F7A5C",
  successBg: "#E3F5EC",
  danger: "#B83A3A",
  dangerBg: "#FBE8E8",
  warning: "#9A6B12",
  warningBg: "#FBF0D9",
  neutralBg: "#F2ECEA",
}

const th = {
  textAlign: "left" as const,
  padding: "11px 18px",
  color: c.textMuted,
  fontSize: "12px",
  fontWeight: 600 as const,
  borderBottom: `1px solid ${c.border}`,
  whiteSpace: "nowrap" as const,
}
const td = { padding: "14px 18px", fontSize: "13.5px", color: c.text, verticalAlign: "middle" as const }
const trBorder = { borderBottom: `1px solid ${c.borderSoft}` }

function Pill({ tone, children }: { tone: "success" | "danger" | "warning" | "neutral"; children: React.ReactNode }) {
  const map = {
    success: { bg: c.successBg, fg: c.success },
    danger: { bg: c.dangerBg, fg: c.danger },
    warning: { bg: c.warningBg, fg: c.warning },
    neutral: { bg: c.neutralBg, fg: c.textMuted },
  }
  const { bg, fg } = map[tone]
  return (
    <span style={{ display: "inline-block", padding: "3px 11px", borderRadius: "999px", fontSize: "12px", fontWeight: 600, background: bg, color: fg }}>
      {children}
    </span>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", overflow: "hidden" }}>
      {children}
    </div>
  )
}

function Summary({ children }: { children: React.ReactNode }) {
  return <div style={{ color: c.textMuted, fontSize: "13px", marginBottom: "14px" }}>{children}</div>
}

function Table({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>{children}</table>
    </Card>
  )
}

function ActionBtn({ tone, onClick, children }: { tone: "danger" | "accent" | "neutral" | "warning"; onClick: () => void; children: React.ReactNode }) {
  const styles = {
    danger: { border: `1px solid #E8B4B4`, color: c.danger, background: "none" },
    accent: { border: `1px solid ${c.accent}`, color: c.accentDark, background: "none" },
    neutral: { border: `1px solid ${c.border}`, color: c.textMuted, background: "none" },
    warning: { border: `1px solid #E3C77E`, color: c.warning, background: "none" },
  }
  return (
    <button onClick={onClick} style={{ ...styles[tone], padding: "4px 12px", borderRadius: "7px", fontSize: "12px", cursor: "pointer", fontWeight: 600 }}>
      {children}
    </button>
  )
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
  const [jobsModalOpen, setJobsModalOpen] = useState(false)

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

  return (
    <div style={{ minHeight: "100vh", background: c.bg, color: c.text, fontFamily: "'Noto Sans JP',sans-serif" }}>
      <div style={{ background: c.surface, borderBottom: `1px solid ${c.border}`, padding: "16px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ color: c.accentDark, fontWeight: 700, fontSize: "16px" }}>irodori+ 管理画面</span>
        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={() => router.push("/admin/features")} style={{ background: c.accent, border: "none", borderRadius: "7px", color: "#fff", padding: "7px 16px", cursor: "pointer", fontSize: "13px", fontWeight: 700 }}>特集管理</button>
          <button onClick={() => setJobsModalOpen(true)} style={{ background: "none", border: `1px solid ${c.accent}`, borderRadius: "7px", color: c.accentDark, padding: "7px 16px", cursor: "pointer", fontSize: "13px", fontWeight: 700 }}>
            求人まとめをLINE再送信
          </button>
          <button onClick={async () => { await fetch("/api/admin-auth", { method: "DELETE" }); router.push("/admin") }} style={{ background: "none", border: `1px solid ${c.border}`, borderRadius: "7px", color: c.textMuted, padding: "7px 16px", cursor: "pointer", fontSize: "13px" }}>ログアウト</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "4px", padding: "20px 32px 0", borderBottom: `1px solid ${c.border}` }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key as Tab)}
            style={{
              background: "none",
              border: "none",
              borderBottom: tab === t.key ? `2px solid ${c.accent}` : "2px solid transparent",
              color: tab === t.key ? c.accentDark : c.textMuted,
              padding: "10px 16px 12px",
              cursor: "pointer",
              fontSize: "13.5px",
              fontWeight: tab === t.key ? 700 : 500,
              marginBottom: "-1px",
            }}>
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ padding: "28px 32px" }}>
        {loading ? (
          <div style={{ color: c.textMuted, padding: "60px", textAlign: "center", fontSize: "13px" }}>読み込み中...</div>
        ) : (
          <>
            {tab === "nurses" && (
              <div>
                <Summary>
                  登録看護師数：<span style={{ color: c.accentDark, fontWeight: 700 }}>{nurses.length}</span> 名
                </Summary>
                <Table>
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
                      <tr key={i} style={trBorder}>
                        <td style={td}>{n.name || "-"}</td>
                        <td style={td}>
                          <Pill tone={n.is_suspended ? "danger" : "success"}>{n.is_suspended ? "停止中" : "有効"}</Pill>
                        </td>
                        <td style={td}>
                          <ActionBtn tone={n.is_suspended ? "accent" : "danger"} onClick={async () => {
                            if (!confirm((n.is_suspended ? "停止解除" : "停止") + "しますか？")) return
                            await call({ action: "toggle_nurse_suspend", id: n.id, suspended: !n.is_suspended })
                            fetchAll()
                          }}>{n.is_suspended ? "解除" : "停止"}</ActionBtn>
                        </td>
                        <td style={td}>
                          <ActionBtn tone="danger" onClick={async () => {
                            if (!confirm("削除しますか？この操作は取り消せません")) return
                            await call({ action: "delete_nurse", id: n.id })
                            fetchAll()
                          }}>削除</ActionBtn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}

            {tab === "facilities" && (
              <div>
                <Summary>
                  登録施設数：<span style={{ color: c.accentDark, fontWeight: 700 }}>{facilities.length}</span> 施設
                </Summary>
                <Table>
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
                      <tr key={i} style={trBorder}>
                        <td style={td}>{f.facility_name || "-"}</td>
                        <td style={td}>
                          {(() => {
                            const isActive = f.plan_status === 'active'
                            return (
                              <select
                                value={isActive ? (f.subscription_plan || 'ume') : 'none'}
                                onChange={async (e) => {
                                  await call({ action: "update_facility_plan", id: f.id, plan: e.target.value })
                                  fetchAll()
                                }}
                                style={{
                                  padding: '5px 10px', borderRadius: '7px', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                                  border: `1px solid ${isActive ? c.accent : c.border}`,
                                  background: isActive ? c.accentSoft : c.neutralBg,
                                  color: isActive ? c.accentDark : c.textMuted,
                                }}
                              >
                                <option value="none">未契約</option>
                                <option value="campaign">キャンペーン（旧ライト）</option>
                                <option value="ume">ライト</option>
                                <option value="take">スタンダード</option>
                                <option value="matsu_monthly">プレミアム</option>
                              </select>
                            )
                          })()}
                        </td>
                        <td style={td}>
                          <button
                            onClick={async () => {
                              await call({ action: "toggle_allow_regular_jobs", id: f.id, value: !f.allow_regular_jobs })
                              fetchAll()
                            }}
                            style={{
                              padding: "4px 13px", borderRadius: "7px", fontSize: "12px", fontWeight: 600, cursor: "pointer",
                              background: f.allow_regular_jobs ? c.successBg : c.neutralBg,
                              color: f.allow_regular_jobs ? c.success : c.textMuted,
                              border: "none",
                            }}
                          >
                            {f.allow_regular_jobs ? "許可中" : "制限中"}
                          </button>
                        </td>
                        <td style={td}>
                          <ActionBtn tone="warning" onClick={async () => {
                            if (!confirm("この施設の全求人を強制停止しますか？")) return
                            await call({ action: "close_jobs_by_facility", facilityId: f.id })
                            alert("全求人を停止しました")
                          }}>強制停止</ActionBtn>
                        </td>
                        <td style={td}>
                          <ActionBtn tone="danger" onClick={async () => {
                            if (!confirm("この施設を削除しますか？この操作は取り消せません")) return
                            await call({ action: "delete_facility", id: f.id })
                            fetchAll()
                          }}>削除</ActionBtn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}

            {tab === "jobs" && (
              <div>
                <Summary>施設ごとの求人・採用充足率（単発・正社員）</Summary>
                <Table>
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
                        <tr key={i} style={trBorder}>
                          <td style={td}>{s.name}</td>
                          <td style={{ ...td, fontVariantNumeric: "tabular-nums" }}>{s.jobs}</td>
                          <td style={{ ...td, fontVariantNumeric: "tabular-nums" }}>{s.applications}</td>
                          <td style={{ ...td, fontVariantNumeric: "tabular-nums" }}>{s.filledJobs}</td>
                          <td style={td}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <div style={{ flex: 1, background: c.neutralBg, borderRadius: "4px", height: "6px" }}>
                                <div style={{ width: rate + "%", background: rate === 100 ? c.success : c.accent, borderRadius: "4px", height: "6px" }} />
                              </div>
                              <span style={{ color: rate === 100 ? c.success : c.accentDark, fontSize: "12px", fontWeight: 600, width: "36px", fontVariantNumeric: "tabular-nums" }}>{rate}%</span>
                            </div>
                          </td>
                          <td style={{ ...td, fontVariantNumeric: "tabular-nums" }}>{s.regularJobs || 0}</td>
                          <td style={{ ...td, fontVariantNumeric: "tabular-nums" }}>{s.regularApplications || 0}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </Table>
              </div>
            )}

            {tab === "applications" && (
              <div>
                <Summary>
                  応募件数：<span style={{ color: c.accentDark, fontWeight: 700 }}>{applications.length}</span> 件（単発・正社員すべて）
                </Summary>
                <Table>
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
                      <tr key={i} style={trBorder}>
                        <td style={{ ...td, color: c.textMuted, whiteSpace: "nowrap" }}>{a.applied_at ? new Date(a.applied_at).toLocaleString("ja-JP") : "-"}</td>
                        <td style={td}>{a.nurse_name}</td>
                        <td style={td}>{a.facility_name}</td>
                        <td style={td}>{a.job_label}</td>
                        <td style={td}>
                          <Pill tone={a.job_type === "regular" ? "warning" : "neutral"}>{a.job_type === "regular" ? "正社員・パート" : "単発"}</Pill>
                        </td>
                        <td style={td}>
                          <Pill tone={a.status === "accepted" ? "success" : a.status === "rejected" ? "danger" : "neutral"}>
                            {statusLabel[a.status] ?? a.status}
                          </Pill>
                        </td>
                        <td style={td}>
                          <ActionBtn tone="accent" onClick={() => setChatModal({ applicationId: a.id, label: `${a.nurse_name} ⇄ ${a.facility_name}` })}>見る</ActionBtn>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}

            {tab === "sales" && <SalesTab facilities={facilities} />}
          </>
        )}
      </div>

      {chatModal && <ChatModal applicationId={chatModal.applicationId} label={chatModal.label} onClose={() => setChatModal(null)} call={call} />}
      {jobsModalOpen && <JobsResendModal onClose={() => setJobsModalOpen(false)} router={router} />}
    </div>
  )
}

function JobsResendModal({ onClose, router }: { onClose: () => void; router: ReturnType<typeof useRouter> }) {
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [spotJobs, setSpotJobs] = useState<any[]>([])
  const [regularJobs, setRegularJobs] = useState<any[]>([])
  const [selectedSpot, setSelectedSpot] = useState<Set<string>>(new Set())
  const [selectedRegular, setSelectedRegular] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch("/api/admin/resend-jobs-now")
      .then(async (res) => {
        if (res.status === 401) { router.push("/admin"); return null }
        return res.json()
      })
      .then((data) => {
        if (!data) return
        setSpotJobs(data.spotJobs ?? [])
        setRegularJobs(data.regularJobs ?? [])
        setSelectedSpot(new Set((data.spotJobs ?? []).map((j: any) => j.id)))
        setSelectedRegular(new Set((data.regularJobs ?? []).map((j: any) => j.id)))
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  function toggle(set: Set<string>, setSet: (s: Set<string>) => void, id: string) {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSet(next)
  }

  async function handleSend() {
    const spotJobIds = Array.from(selectedSpot)
    const regularJobIds = Array.from(selectedRegular)
    if (spotJobIds.length === 0 && regularJobIds.length === 0) {
      alert("送る求人を1件以上選んでね")
      return
    }
    if (!confirm(`選んだ求人（単発${spotJobIds.length}件・常勤/パート${regularJobIds.length}件）をLINEの友だち全員に今すぐ送信します。\n\nよろしいですか？`)) {
      return
    }
    setSending(true)
    try {
      const res = await fetch("/api/admin/resend-jobs-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spotJobIds, regularJobIds }),
      })
      if (res.status === 401) { router.push("/admin"); return }
      const data = await res.json()
      if (!res.ok) {
        alert(`送信できませんでした: ${data.error?.message || data.error || "不明なエラー"}`)
      } else if (data.sent === false) {
        alert(`送信しませんでした（${data.reason || ""}）`)
      } else {
        alert(`LINEに送信しました！（単発${data.spotCount ?? 0}件・常勤/パート${data.regularCount ?? 0}件）`)
        onClose()
      }
    } catch (e: any) {
      alert(`送信できませんでした: ${e.message}`)
    } finally {
      setSending(false)
    }
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(43,36,32,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", width: "640px", maxHeight: "80vh", display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(43,36,32,0.18)" }}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${c.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: c.text, fontWeight: 700, fontSize: "14px" }}>送るLINE求人まとめを選ぶ</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: c.textMuted, fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: "18px 20px", overflowY: "auto", flex: 1, background: c.bg }}>
          {loading ? (
            <div style={{ color: c.textMuted, textAlign: "center", padding: "20px", fontSize: "13px" }}>読み込み中...</div>
          ) : spotJobs.length === 0 && regularJobs.length === 0 ? (
            <div style={{ color: c.textMuted, textAlign: "center", padding: "20px", fontSize: "13px" }}>募集中の求人がありません</div>
          ) : (
            <>
              {spotJobs.length > 0 && (
                <div style={{ marginBottom: "18px" }}>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: c.textMuted, marginBottom: "8px" }}>単発求人（{spotJobs.length}件）</div>
                  {spotJobs.map((j) => {
                    const wageLabel = j.wage_type === "hourly" ? `時給¥${j.wage_amount?.toLocaleString()}` : `日給¥${j.wage_amount?.toLocaleString()}`
                    return (
                      <label key={j.id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 10px", background: c.surface, border: `1px solid ${c.borderSoft}`, borderRadius: "8px", marginBottom: "6px", fontSize: "13px", color: c.text, cursor: "pointer" }}>
                        <input type="checkbox" checked={selectedSpot.has(j.id)} onChange={() => toggle(selectedSpot, setSelectedSpot, j.id)} />
                        {j.work_date} {j.time_from?.slice(0, 5)}〜{j.time_to?.slice(0, 5)}（{j.facility_type}）{wageLabel}
                      </label>
                    )
                  })}
                </div>
              )}
              {regularJobs.length > 0 && (
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: c.textMuted, marginBottom: "8px" }}>常勤・パート求人（{regularJobs.length}件）</div>
                  {regularJobs.map((j) => {
                    const salaryLabel = j.salary_type && j.salary_amount ? `${j.salary_type}¥${j.salary_amount.toLocaleString()}` : ""
                    return (
                      <label key={j.id} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 10px", background: c.surface, border: `1px solid ${c.borderSoft}`, borderRadius: "8px", marginBottom: "6px", fontSize: "13px", color: c.text, cursor: "pointer" }}>
                        <input type="checkbox" checked={selectedRegular.has(j.id)} onChange={() => toggle(selectedRegular, setSelectedRegular, j.id)} />
                        {j.title}（{j.employment_type}）{salaryLabel}
                      </label>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
        {!loading && (spotJobs.length > 0 || regularJobs.length > 0) && (
          <div style={{ padding: "14px 20px", borderTop: `1px solid ${c.border}`, display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <button onClick={onClose} style={{ background: "none", border: `1px solid ${c.border}`, borderRadius: "7px", color: c.textMuted, padding: "8px 16px", cursor: "pointer", fontSize: "13px" }}>キャンセル</button>
            <button onClick={handleSend} disabled={sending} style={{ background: c.accent, border: "none", borderRadius: "7px", color: "#fff", padding: "8px 16px", cursor: sending ? "default" : "pointer", fontSize: "13px", fontWeight: 700, opacity: sending ? 0.6 : 1 }}>
              {sending ? "送信中..." : "選んだ求人をLINE送信"}
            </button>
          </div>
        )}
      </div>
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
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(43,36,32,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: "14px", width: "600px", maxHeight: "80vh", display: "flex", flexDirection: "column", boxShadow: "0 12px 40px rgba(43,36,32,0.18)" }}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${c.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: c.text, fontWeight: 700, fontSize: "14px" }}>{label}</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: c.textMuted, fontSize: "20px", cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: "18px 20px", overflowY: "auto", flex: 1, background: c.bg }}>
          {loading ? (
            <div style={{ color: c.textMuted, textAlign: "center", padding: "20px", fontSize: "13px" }}>読み込み中...</div>
          ) : messages.length === 0 ? (
            <div style={{ color: c.textMuted, textAlign: "center", padding: "20px", fontSize: "13px" }}>まだメッセージはありません</div>
          ) : (
            messages.map((m, i) => {
              const isFacility = m.sender === "facility"
              return (
                <div key={i} style={{ marginBottom: "14px", display: "flex", justifyContent: isFacility ? "flex-end" : "flex-start" }}>
                  <div style={{ maxWidth: "75%" }}>
                    <div style={{ fontSize: "11px", color: c.textMuted, marginBottom: "3px", textAlign: isFacility ? "right" : "left" }}>
                      {isFacility ? "施設" : m.sender === "nurse" ? "看護師" : "不明"}　{new Date(m.created_at).toLocaleString("ja-JP")}
                    </div>
                    <div style={{ background: isFacility ? c.accent : c.surface, color: isFacility ? "#fff" : c.text, border: isFacility ? "none" : `1px solid ${c.border}`, padding: "9px 13px", borderRadius: "12px", fontSize: "13px", whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                      {m.body || (m.image_url ? "📷 画像" : "")}
                    </div>
                  </div>
                </div>
              )
            })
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

  if (loading) return <div style={{ color: c.textMuted, padding: "60px", textAlign: "center", fontSize: "13px" }}>Stripeデータ取得中...</div>

  const activeCount = sales?.activeSubscriptions ?? 0
  const mrr = facilities.filter(f => f.plan_status === "active" && f.id !== "2f22fea3-4f1f-4fac-9053-1f8d4b14f523" && f.id !== "b73dabe5-71a3-4b44-b18c-b73ff5678386").reduce((sum, f) => { const prices: Record<string, number> = { campaign: 11000, ume: 11000, take: 29800, matsu_monthly: 39800 }; return sum + (prices[f.subscription_plan] ?? 0) }, 0)

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "16px", marginBottom: "28px" }}>
        {[
          { label: "課金中施設", value: activeCount + " 施設", color: c.accentDark },
          { label: "MRR（月次売上）", value: "¥" + mrr.toLocaleString(), color: c.success },
          { label: "登録施設総数", value: facilities.length + " 施設", color: c.text },
        ].map((card, i) => (
          <Card key={i}>
            <div style={{ padding: "20px 22px" }}>
              <div style={{ color: c.textMuted, fontSize: "12px", marginBottom: "10px" }}>{card.label}</div>
              <div style={{ color: card.color, fontSize: "26px", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{card.value}</div>
            </div>
          </Card>
        ))}
      </div>
      <div style={{ color: c.textMuted, fontSize: "12px" }}>※ MRRは課金中施設数 × ¥10,000で算出。Stripe本番切り替え後に正確な数値が反映されます。</div>
    </div>
  )
}
