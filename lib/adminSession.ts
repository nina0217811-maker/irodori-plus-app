import crypto from "crypto"

const COOKIE_NAME = "admin_session"
const SESSION_MS = 12 * 60 * 60 * 1000 // 12時間

function secret() {
  // ADMIN_PASSWORD はサーバー専用の環境変数（NEXT_PUBLIC_ではない）なので、
  // 署名鍵の流用として安全に使える
  const s = process.env.ADMIN_PASSWORD
  if (!s) throw new Error("ADMIN_PASSWORD is not set")
  return s
}

function sign(payload: string) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("hex")
}

export function createAdminToken(): string {
  const exp = Date.now() + SESSION_MS
  const payload = String(exp)
  return `${payload}.${sign(payload)}`
}

export function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token) return false
  const parts = token.split(".")
  if (parts.length !== 2) return false
  const [payload, sig] = parts
  let expected: string
  try {
    expected = sign(payload)
  } catch {
    return false
  }
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  if (!crypto.timingSafeEqual(a, b)) return false
  const exp = Number(payload)
  return Number.isFinite(exp) && Date.now() < exp
}

export { COOKIE_NAME }
