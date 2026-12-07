'use client'

import { useState } from 'react'
import Link from 'next/link'
import { format, isSameDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { SessionDTO } from '@/types/api'
import { sessionApi } from '@/services/api'
import { safeHref } from '@/utils/safeHref'
import { Users, MapPin, Video, Clock } from 'lucide-react'

/** "11월 27일 (목) 20:00 – 23:00". 서버 시각은 한국 시간이라 그대로 읽는다. */
export function formatSessionTime(startAt: string, endAt: string) {
  const start = new Date(startAt)
  const end = new Date(endAt)
  const startText = format(start, 'M월 d일 (EEE) HH:mm', { locale: ko })
  return `${startText} – ${format(end, isSameDay(start, end) ? 'HH:mm' : 'M월 d일 HH:mm', { locale: ko })}`
}

interface SessionCardProps {
  session: SessionDTO
  isAuthenticated: boolean
  onRequireLogin: () => void
  onChanged: () => void
  /** 모임 관리자에게만 삭제 버튼을 보여 준다 */
  canDelete?: boolean
}

export default function SessionCard({ session, isAuthenticated, onRequireLogin, onChanged, canDelete }: SessionCardProps) {
  const [busy, setBusy] = useState(false)
  const full = session.capacity !== null && session.participantCount >= session.capacity
  const link = session.place ? safeHref(session.place) : undefined

  const run = async (action: () => Promise<unknown>) => {
    if (!isAuthenticated) {
      onRequireLogin()
      return
    }
    setBusy(true)
    try {
      await action()
      onChanged()
    } catch (error: any) {
      alert(error.response?.data?.message || '요청에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="flex flex-col gap-2 bg-white border border-gray-200 rounded-xl p-4" aria-label={session.title}>
      <div className="flex items-center justify-between gap-2 text-xs">
        {session.ongoing ? (
          <span className="inline-flex items-center gap-1 font-semibold text-red-500">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
            진행 중
          </span>
        ) : (
          <span className="font-medium text-primary">예정</span>
        )}
        <Link href={`/social-gathering/${session.groupId}`} className="truncate text-gray-500 hover:text-primary">
          {session.groupName}
        </Link>
      </div>

      <h3 className="font-semibold text-gray-900 line-clamp-2">{session.title}</h3>
      <p className="flex items-center gap-1.5 text-sm text-gray-600">
        <Clock className="w-4 h-4 shrink-0 text-gray-400" aria-hidden="true" />
        {formatSessionTime(session.startAt, session.endAt)}
      </p>
      {session.place && (
        <p className="flex items-center gap-1.5 text-sm text-gray-600 min-w-0">
          {link?.startsWith('http') ? (
            <>
              <Video className="w-4 h-4 shrink-0 text-gray-400" aria-hidden="true" />
              <a href={link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                온라인 참여 링크
              </a>
            </>
          ) : (
            <>
              <MapPin className="w-4 h-4 shrink-0 text-gray-400" aria-hidden="true" />
              <span className="truncate">{session.place}</span>
            </>
          )}
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 pt-2">
        <span className="inline-flex items-center gap-1.5 text-sm text-gray-500">
          <Users className="w-4 h-4" aria-hidden="true" />
          {session.participantCount}
          {session.capacity !== null ? `/${session.capacity}` : '명'} 참여
        </span>
        <div className="flex gap-2">
          {canDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={() => confirm('이 일정을 지울까요?') && run(() => sessionApi.deleteSession(session.id))}
              className="px-3 py-1.5 text-sm text-red-500 rounded-lg hover:bg-red-50 disabled:opacity-50"
            >
              삭제
            </button>
          )}
          {session.joined ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => sessionApi.leave(session.id))}
              className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50"
            >
              참여 취소
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || full}
              onClick={() => run(() => sessionApi.join(session.id))}
              className="px-3 py-1.5 text-sm bg-primary text-white rounded-lg hover:bg-secondary disabled:opacity-50"
            >
              {full ? '정원 마감' : '참여 신청'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
