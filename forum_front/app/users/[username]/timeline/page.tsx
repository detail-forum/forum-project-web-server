'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useSelector } from 'react-redux'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { ArrowLeft, Target, FileText, GitCommitHorizontal, GitPullRequest, BookMarked, ExternalLink } from 'lucide-react'
import type { RootState } from '@/store/store'
import type { TimelineDTO, TimelineItemDTO } from '@/types/api'
import { activityApi } from '@/services/api'
import { getUsernameFromToken } from '@/utils/jwt'
import { safeHref } from '@/utils/safeHref'
import Header from '@/components/Header'
import LoginModal from '@/components/LoginModal'

type Filter = 'ALL' | TimelineItemDTO['type']
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'ACTIVITY', label: '모각코' },
  { value: 'POST', label: '글' },
  { value: 'GITHUB', label: 'GitHub' },
]

function ItemIcon({ item }: { item: TimelineItemDTO }) {
  const cls = 'w-4 h-4'
  if (item.type === 'ACTIVITY') return <Target className={`${cls} text-green-600`} aria-hidden="true" />
  if (item.type === 'POST') return <FileText className={`${cls} text-primary`} aria-hidden="true" />
  if (item.title.startsWith('PR ')) return <GitPullRequest className={`${cls} text-purple-600`} aria-hidden="true" />
  if (item.title.startsWith('새 저장소')) return <BookMarked className={`${cls} text-gray-700`} aria-hidden="true" />
  return <GitCommitHorizontal className={`${cls} text-gray-700`} aria-hidden="true" />
}

function ItemTitle({ item }: { item: TimelineItemDTO }) {
  if (!item.url) return <span>{item.title}</span>
  const external = safeHref(item.url)
  if (item.url.startsWith('http')) {
    return external ? (
      <a href={external} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
        {item.title}
        <ExternalLink className="w-3 h-3 text-gray-400" aria-label="새 창" />
      </a>
    ) : (
      <span>{item.title}</span>
    )
  }
  return (
    <Link href={item.url} className="hover:text-primary">
      {item.title}
    </Link>
  )
}

/** 최근 90일 기록을 날짜별로: 끝낸 모각코 활동, 쓴 글, GitHub 공개 활동 */
export default function TimelinePage() {
  const { username } = useParams<{ username: string }>()
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated)
  const [data, setData] = useState<TimelineDTO | null>(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [showLoginModal, setShowLoginModal] = useState(false)
  const isOwn = isAuthenticated && getUsernameFromToken() === username

  useEffect(() => {
    activityApi
      .getTimeline(username)
      .then((response) => (response.success ? setData(response.data) : setFailed(true)))
      .catch(() => setFailed(true))
  }, [username])

  const counts = useMemo(() => {
    const c = { ACTIVITY: 0, POST: 0, GITHUB: 0 }
    data?.items.forEach((i) => c[i.type]++)
    return c
  }, [data])

  // 날짜별로 묶는다 (서버가 최신순으로 준다)
  const days = useMemo(() => {
    const groups: { date: string; items: TimelineItemDTO[] }[] = []
    for (const item of data?.items ?? []) {
      if (filter !== 'ALL' && item.type !== filter) continue
      const date = item.at.slice(0, 10)
      if (groups[groups.length - 1]?.date !== date) groups.push({ date, items: [] })
      groups[groups.length - 1].items.push(item)
    }
    return groups
  }, [data, filter])

  return (
    <div className="min-h-screen bg-gray-50">
      <Header onLoginClick={() => setShowLoginModal(true)} />
      {showLoginModal && <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} />}

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <Link href={`/users/${username}`} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-primary mb-4">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {username} 프로필
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">{username}의 타임라인</h1>

        {failed ? (
          <p className="text-gray-500">타임라인을 불러오지 못했습니다.</p>
        ) : !data ? (
          <p className="text-gray-500">불러오는 중...</p>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-4">
              최근 {data.days}일 · 모각코 {counts.ACTIVITY} · 글 {counts.POST}
              {data.gitHubLogin && ` · GitHub ${counts.GITHUB}`}
            </p>

            {data.gitHubLogin ? (
              <p className={`text-sm mb-6 ${data.gitHubOk ? 'text-gray-600' : 'text-amber-600'}`}>
                {data.gitHubOk ? (
                  <>
                    GitHub{' '}
                    <a href={`https://github.com/${data.gitHubLogin}`} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-primary">
                      @{data.gitHubLogin}
                    </a>
                    의 공개 활동(push·PR·새 저장소)을 함께 보여 줍니다.
                  </>
                ) : (
                  '지금은 GitHub 활동을 가져오지 못했습니다. 잠시 후 다시 열어 보세요.'
                )}
              </p>
            ) : (
              isOwn && (
                <p className="text-sm text-gray-600 mb-6">
                  <Link href="/settings" className="text-primary hover:underline">
                    설정
                  </Link>
                  에서 GitHub 계정을 연결하면 커밋·PR도 함께 보입니다.
                </p>
              )
            )}

            <div className="flex flex-wrap gap-2 mb-8" role="group" aria-label="종류 거르기">
              {FILTERS.filter((f) => f.value !== 'GITHUB' || data.gitHubLogin).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                    filter === f.value ? 'bg-primary text-white' : 'bg-white border border-gray-300 text-gray-700 hover:border-primary'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {days.length === 0 ? (
              <p className="text-gray-500">최근 {data.days}일 동안의 기록이 없습니다.</p>
            ) : (
              <div className="space-y-8">
                {days.map((day) => (
                  <section key={day.date} aria-labelledby={`day-${day.date}`}>
                    <h2 id={`day-${day.date}`} className="sticky top-16 z-10 bg-gray-50/95 backdrop-blur py-1 mb-3 text-sm font-semibold text-gray-900">
                      {format(new Date(day.items[0].at), 'M월 d일 (EEE)', { locale: ko })}
                      <span className="ml-2 font-normal text-gray-500">{day.items.length}개</span>
                    </h2>
                    <ol className="relative border-l border-gray-200 ml-3 space-y-4">
                      {day.items.map((item, i) => (
                        <li key={`${item.type}-${item.at}-${i}`} className="ml-6">
                          <span className="absolute -left-3 flex items-center justify-center w-6 h-6 bg-white border border-gray-200 rounded-full">
                            <ItemIcon item={item} />
                          </span>
                          <div className="bg-white border border-gray-200 rounded-xl px-4 py-3">
                            <div className="flex items-start justify-between gap-3">
                              <p className="font-medium text-gray-900 min-w-0 break-words">
                                <ItemTitle item={item} />
                              </p>
                              <time dateTime={item.at} className="shrink-0 text-xs text-gray-400">
                                {format(new Date(item.at), 'HH:mm')}
                              </time>
                            </div>
                            {item.detail && <p className="mt-1 text-sm text-gray-600 whitespace-pre-wrap break-words">{item.detail}</p>}
                            {item.groupName && <p className="mt-1 text-xs text-gray-400">{item.groupName}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
