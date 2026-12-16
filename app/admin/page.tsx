"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"

export default function AdminLogin() {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const router = useRouter()

  const handleLogin = async () => {
    const res = await fetch("/api/admin-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
    if (res.ok) {
      router.push("/admin/dashboard")
    } else {
      setError("パスワードが違います")
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "#FAF6F3", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Noto Sans JP', sans-serif" }}>
      <div style={{ background: "#FFFFFF", border: "1px solid #E8DEDC", borderRadius: "14px", padding: "48px", width: "360px", boxShadow: "0 12px 40px rgba(43,36,32,0.06)" }}>
        <div style={{ marginBottom: "32px", textAlign: "center" }}>
          <div style={{ color: "#C45A5A", fontSize: "13px", letterSpacing: "0.1em", marginBottom: "8px", fontWeight: 700 }}>irodori+</div>
          <div style={{ color: "#2B2420", fontSize: "20px", fontWeight: 700 }}>管理画面</div>
        </div>
        <input
          type="password"
          placeholder="パスワード"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleLogin()}
          style={{ width: "100%", background: "#FAF6F3", border: "1px solid #E8DEDC", borderRadius: "8px", padding: "12px 16px", color: "#2B2420", fontSize: "14px", outline: "none", boxSizing: "border-box", marginBottom: "12px" }}
        />
        {error && <div style={{ color: "#B83A3A", fontSize: "13px", marginBottom: "12px" }}>{error}</div>}
        <button onClick={handleLogin} style={{ width: "100%", background: "#E07070", border: "none", borderRadius: "8px", padding: "12px", color: "#fff", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}>ログイン</button>
      </div>
    </div>
  )
}
