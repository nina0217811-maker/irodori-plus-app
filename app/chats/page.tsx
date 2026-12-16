'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'

type ChatRoom = {
  application_id: string
  other_name: string
  last_message: string
  last_message_at: string
  last_message_sender_id: string
  job_subtitle: string
  unread: boolean
  status: 'pending' | 'accepted'
}

const C = { primary: '#E07070', dark: '#C45A5A', light: '#FDF0F0', bg: '#FBF7F7', card: '#FFFFFF', border: '#EDE0E0', sub: '#64748B' }

export default function ChatsPage() {
  const router = useRouter()
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<'nurse' | 'facility' | null>(null)

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const { data: facility } = await supabase.from('facilities').select('id').eq('id', user.id).maybeSingle()
      const isFactility = !!facility
      setRole(isFactility ? 'facility' : 'nurse')

      let apps: any[] = []

      if (isFactility) {
        const { data: jobs } = await supabase.from('jobs').select('id').eq('facility_id', user.id)
        const { data: regularJobsOwned } = await supabase.from('regular_jobs').select('id').eq('facility_id', user.id)
        const jobIds = jobs?.map(j => j.id) ?? []
        const regularJobIds = regularJobsOwned?.map(j => j.id) ?? []
        const [spotRes, regularRes] = await Promise.all([
          jobIds.length > 0
            ? supabase.from('applications').select('id, status, nurse_id, job_id, job_type').eq('job_type', 'spot').in('job_id', jobIds).in('status', ['pending', 'accepted'])
            : Promise.resolve({ data: [] as any[] }),
          regularJobIds.length > 0
            ? supabase.from('applications').select('id, status, nurse_id, job_id, job_type').eq('job_type', 'regular').in('job_id', regularJobIds).in('status', ['pending', 'accepted'])
            : Promise.resolve({ data: [] as any[] }),
        ])
        apps = [...(spotRes.data ?? []), ...(regularRes.data ?? [])]
      } else {
        const { data } = await supabase
          .from('applications')
          .select('id, status, nurse_id, job_id, job_type')
          .eq('nurse_id', user.id)
          .in('status', ['pending', 'accepted'])
        apps = data ?? []
      }

      if (apps.length === 0) { setLoading(false); return }

      const rooms: ChatRoom[] = []

      for (const app of apps) {
        const { data: messages } = await supabase
          .from('messages')
          .select('body, created_at, sender_id')
          .eq('application_id', app.id)
          .order('created_at', { ascending: false })
          .limit(1)

        const isRegular = app.job_type === 'regular'
        const { data: job } = isRegular
          ? await supabase.from('regular_jobs').select('title, salary_type, salary_amount, facility_id').eq('id', app.job_id).single()
          : await supabase.from('jobs').select('work_date, wage_amount, facility_id').eq('id', app.job_id).single()

        let otherName = ''
        if (isFactility) {
          const { data: np } = await supabase.from('nurse_profiles').select('name').eq('id', app.nurse_id).maybeSingle()
          otherName = np?.name ?? '看護師'
        } else {
          const { data: fac } = await supabase.from('facility_profiles_public').select('facility_name').eq('id', job?.facility_id).maybeSingle()
          otherName = fac?.facility_name ?? '施設'
        }

        const lastMsg = messages?.[0]
        const lastMsgAt = lastMsg?.created_at ?? ''
        const lastMsgSenderId = lastMsg?.sender_id ?? ''

        // 未読判定：自分以外が送ったメッセージで、最終既読時刻より新しいもの
        const storageKey = `chat_read_${app.id}`
        const lastReadAt = localStorage.getItem(storageKey) ?? ''
        const isUnread = lastMsgSenderId !== user.id &&
          lastMsgAt !== '' &&
          (!lastReadAt || new Date(lastMsgAt) > new Date(lastReadAt))

        const jobSubtitle = isRegular
          ? `💼 ${(job as any)?.title ?? ''}　${(job as any)?.salary_type ?? ''} ¥${(job as any)?.salary_amount?.toLocaleString() ?? ''}`
          : `📅 ${(job as any)?.work_date ?? ''}　💰 ¥${(job as any)?.wage_amount?.toLocaleString() ?? ''}`

        rooms.push({
          application_id: app.id,
          other_name: otherName,
          last_message: lastMsg?.body ?? 'メッセージなし',
          last_message_at: lastMsgAt,
          last_message_sender_id: lastMsgSenderId,
          job_subtitle: jobSubtitle,
          unread: isUnread,
          status: app.status,
        })
      }

      // 未読を上に、その後最新順に並べる
      rooms.sort((a, b) => {
        if (a.unread && !b.unread) return -1
        if (!a.unread && b.unread) return 1
        return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      })

      setChatRooms(rooms)
      setLoading(false)
    }
    init()
  }, [])

  return (
    <div style={{ background: C.bg, minHeight: '100vh', paddingBottom: 60 }}>
      <div style={{ maxWidth: 700, margin: '0 auto', padding: '32px 20px' }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 24 }}>💬 チャット</h1>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: C.sub }}>読み込み中...</div>
        ) : chatRooms.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 60, background: C.card, borderRadius: 12, border: `1px solid ${C.border}`, color: C.sub }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>💬</div>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>チャットはありません</div>
            <div style={{ fontSize: 13 }}>応募するとチャットが始まります</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {chatRooms.map(room => (
              <Link
                key={room.application_id}
                href={`/chat/${room.application_id}`}
                style={{ textDecoration: 'none' }}
                onClick={() => {
                  // チャットを開いたとき既読にする
                  localStorage.setItem(`chat_read_${room.application_id}`, new Date().toISOString())
                }}
              >
                <div style={{
                  background: room.unread ? '#FFF5F5' : C.card,
                  padding: '16px 20px',
                  borderBottom: `1px solid ${C.border}`,
                  display: 'flex',
                  gap: 16,
                  alignItems: 'center',
                  cursor: 'pointer',
                  borderLeft: room.unread ? '4px solid #E07070' : '4px solid transparent',
                }}>
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <div style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      background: `linear-gradient(135deg, ${C.primary}, #C0727A)`,
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 20,
                      fontWeight: 700,
                    }}>
                      {room.other_name.charAt(0)}
                    </div>
                    {room.unread && (
                      <div style={{
                        position: 'absolute',
                        top: -2,
                        right: -2,
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        background: '#E07070',
                        border: '2px solid #fff',
                      }} />
                    )}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <div style={{ fontWeight: room.unread ? 700 : 600, fontSize: 15, color: room.unread ? '#C45A5A' : '#1A2235' }}>
                        {room.other_name}
                      </div>
                      <div style={{ fontSize: 11, color: C.sub }}>
                        {room.last_message_at ? new Date(room.last_message_at).toLocaleDateString('ja-JP') : ''}
                      </div>
                    </div>
                    <div style={{ fontSize: 13, color: room.unread ? '#C45A5A' : C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: room.unread ? 600 : 400 }}>
                      {room.last_message.length > 40 ? room.last_message.slice(0, 40) + '...' : room.last_message}
                    </div>
                    <div style={{ fontSize: 12, color: C.sub, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: 12,
                        fontWeight: 700,
                        padding: '3px 11px',
                        borderRadius: 20,
                        border: `1.5px solid ${room.status === 'accepted' ? '#6BAF92' : '#E0A030'}`,
                        background: room.status === 'accepted' ? '#E8F8EF' : '#FFF6E0',
                        color: room.status === 'accepted' ? '#1B6E45' : '#8A5A00',
                        whiteSpace: 'nowrap',
                      }}>
                        {room.status === 'accepted' ? '✓ 採用済み' : '● 応募中'}
                      </span>
                      <span>{room.job_subtitle}</span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
