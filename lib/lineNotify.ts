import { supabase } from '@/lib/supabase'

// ログイン中ユーザーのトークン付きでLINE一斉通知を叩く
export async function notifyLine(message: string) {
  const { data: { session } } = await supabase.auth.getSession()
  return fetch('/api/line-notify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.access_token ? { 'x-user-token': session.access_token } : {}),
    },
    body: JSON.stringify({ message }),
  })
}
