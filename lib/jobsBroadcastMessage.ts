// 「求人まとめ」LINE一斉送信の本文を組み立てる。
// 1件ずつ空行を入れて2行に分け、スマホのLINEでも詰まって見えないようにしている。

type SpotJob = {
  work_date: string
  time_from: string
  time_to: string
  facility_type: string
  wage_amount: number
  wage_type: string
}

type RegularJob = {
  title: string
  employment_type: string
  salary_type: string | null
  salary_amount: number | null
}

export function buildJobsBroadcastMessage(spotJobs: SpotJob[], regularJobs: RegularJob[]): string {
  const now = new Date()
  const monthLabel = `${now.getFullYear()}年${now.getMonth() + 1}月`

  let body = `【${monthLabel}の募集中求人まとめ】\n今月も看護師さんを募集しています✨`

  if (spotJobs.length > 0) {
    body += `\n\n■単発求人（${spotJobs.length}件）\n`
    body += spotJobs.map((j) => {
      const wageLabel = j.wage_type === "hourly" ? `時給¥${j.wage_amount?.toLocaleString()}` : `日給¥${j.wage_amount?.toLocaleString()}`
      const timeFrom = j.time_from?.slice(0, 5)
      const timeTo = j.time_to?.slice(0, 5)
      return `\n・${j.work_date} ${timeFrom}〜${timeTo}\n　${j.facility_type} / ${wageLabel}`
    }).join("\n")
    body += `\n\n👉 https://irodori0305.jp/jobs`
  }

  if (regularJobs.length > 0) {
    body += `\n\n■常勤・パート求人（${regularJobs.length}件）\n`
    body += regularJobs.map((j) => {
      const salaryLabel = j.salary_type && j.salary_amount ? `${j.salary_type}¥${j.salary_amount.toLocaleString()}` : ""
      return `\n・${j.title}\n　${j.employment_type}${salaryLabel ? ` / ${salaryLabel}` : ""}`
    }).join("\n")
    body += `\n\n👉 https://irodori0305.jp/regular-jobs`
  }

  return body
}
