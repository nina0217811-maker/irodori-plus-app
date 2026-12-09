// 本部・公式アカウントだけが使える「テスト投稿」(LINE・メール通知を送らない)
export const TEST_FACILITY_IDS = [
  'b73dabe5-71a3-4b44-b18c-b73ff5678386', // irodori本部
  '2f22fea3-4f1f-4fac-9053-1f8d4b14f523', // irodori＋公式
]
export const canUseTestMode = (id: string | null) => !!id && TEST_FACILITY_IDS.includes(id)
