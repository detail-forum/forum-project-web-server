'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSelector } from 'react-redux'
import { Radio, CalendarDays, ArrowRight } from 'lucide-react'
import type { RootState } from '@/store/store'
import type { SessionDTO } from '@/types/api'
import { sessionApi } from '@/services/api'
import SessionCard from './SessionCard'
import MyActivityPanel from './MyActivityPanel'
import ActivityFeed from './ActivityFeed'

interface MogakcoHomeProps {
  onRequireLogin: () => void
  /** 왼쪽 본문 맨 아래에 붙는 영역 (최신 토론 글) */
  children?: React.ReactNode
}

/** 메인 화면 본문: 모각코 일정, 내 기록·최근 활동, 최신 토론 */
export default function MogakcoHome({ onRequireLogin, children }: MogakcoHomeProps) {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated)
  const [sessions, setSessions] = useState<SessionDTO[] | null>(null)
  const [feedKey, setFeedKey] = useState(0)
  const [panelKey, setPanelKey] = useState(0)

  const load = useCallback(() => {
    sessionApi
      .getOpenSessions(7)
      .then((response) => setSessions(response.success ? response.data : []))
      .catch(() => setSessions([]))
  }, [])

  // 로그인 상태가 바뀌면 "참여함" 표시가 달라지므로 다시 불러온다.
  useEffect(() => {
    load()
  }, [load, isAuthenticated])

  const ongoing = sessions?.filter((s) => s.ongoing) ?? []
  // 로그인했으면 내가 신청한 일정을 앞에 둔다.
  const upcoming = (sessions?.filter((s) => !s.ongoing) ?? []).sort((a, b) => Number(b.joined) - Number(a.joined))

  const cards = (list: SessionDTO[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {list.map((s) => (
        <SessionCard key={s.id} session={s} isAuthenticated={isAuthenticated} onRequireLogin={onRequireLogin} onChanged={load} />
      ))}
    </div>
  )

  const heading = (id: string, icon: React.ReactNode, text: string, action?: React.ReactNode) => (
    <div className="flex items-center justify-between gap-4 mb-4">
      <h2 id={id} className="flex items-center gap-2 text-xl font-bold text-gray-900 scroll-mt-24">
        {icon}
        {text}
      </h2>
      {action}
    </div>
  )

  const panel = (
    <MyActivityPanel
      isAuthenticated={isAuthenticated}
      onRequireLogin={onRequireLogin}
      joinedOngoing={ongoing.filter((s) => s.joined)}
      onCompleted={() => setFeedKey((k) => k + 1)}
      refreshKey={panelKey}
    />
  )

  // 한 번만 그리고 순서는 CSS로 바꾼다. 작은 화면: 진행 중 → 내 기록·최근 활동 → 다가오는 일정 → 최신 토론.
  // 큰 화면: 왼쪽 두 칸에 일정·토론, 오른쪽 한 칸(사이드바)에 내 기록·최근 활동.
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 flex flex-col gap-10 lg:grid lg:grid-cols-3 lg:gap-x-8 lg:items-start">
      <section aria-labelledby="ongoing-title" className="order-1 lg:order-none lg:col-span-2 lg:col-start-1 min-w-0">
        {heading(
          'ongoing-title',
          <Radio className="w-5 h-5 text-red-500" aria-hidden="true" />,
          '지금 진행 중인 모각코',
          <Link href="/social-gathering" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-primary">
            모임 둘러보기 <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>,
        )}
        {sessions === null ? (
          <p className="text-gray-500">불러오는 중...</p>
        ) : ongoing.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-gray-500">
            지금 진행 중인 모각코가 없습니다.{' '}
            <Link href="/social-gathering" className="text-primary hover:underline">
              모임에서 일정을 열어 보세요
            </Link>
          </div>
        ) : (
          cards(ongoing)
        )}
      </section>

      <aside
        className="order-2 lg:order-none lg:col-start-3 lg:row-start-1 lg:row-span-3 lg:sticky lg:top-24 space-y-6"
        aria-label="내 기록과 최근 활동"
      >
        {panel}
        <ActivityFeed refreshKey={feedKey} onChanged={() => setPanelKey((k) => k + 1)} />
      </aside>

      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming-title" className="order-3 lg:order-none lg:col-span-2 lg:col-start-1 min-w-0">
          {heading('upcoming-title', <CalendarDays className="w-5 h-5 text-primary" aria-hidden="true" />, '다가오는 일정')}
          {cards(upcoming)}
        </section>
      )}

      {children && <div className="order-4 lg:order-none lg:col-span-2 lg:col-start-1 min-w-0">{children}</div>}
    </div>
  )
}
