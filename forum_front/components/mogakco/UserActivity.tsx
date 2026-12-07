'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Sprout, Flame, History } from 'lucide-react'
import type { UserActivityDTO } from '@/types/api'
import { activityApi } from '@/services/api'
import Grass from './Grass'
import { ActivityItem } from './ActivityFeed'

/** 프로필의 모각코 기록. 다른 사람이 보는 것과 본인이 보는 것이 같다. */
export default function UserActivity({ username, isOwnProfile }: { username: string; isOwnProfile: boolean }) {
  const [data, setData] = useState<UserActivityDTO | null>(null)

  const load = useCallback(() => {
    activityApi
      .getUser(username)
      .then((response) => response.success && setData(response.data))
      .catch(() => setData(null))
  }, [username])

  useEffect(() => {
    load()
  }, [load])

  if (!data) return null
  const activeDays = data.days.filter((d) => d.count > 0).length

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-6 mb-8" aria-labelledby="profile-activity-title">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 id="profile-activity-title" className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <Sprout className="w-5 h-5 text-green-600" aria-hidden="true" />
          모각코 기록
        </h2>
        <span className="inline-flex items-center gap-1 text-sm text-gray-600">
          <Flame className={`w-4 h-4 ${data.streak > 0 ? 'text-orange-500' : 'text-gray-400'}`} aria-hidden="true" />
          연속 <strong className="text-orange-500">{data.streak}</strong>일 · 최근 1년 {activeDays}일 활동
        </span>
      </div>
      {isOwnProfile && <p className="text-xs text-gray-500 mb-3">다른 사람에게도 이렇게 보입니다.</p>}

      <div className="overflow-x-auto pb-2">
        <Grass days={data.days} label={`최근 1년 동안 ${activeDays}일 활동, 연속 ${data.streak}일`} />
      </div>

      <div className="mt-5 mb-1 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-700">최근에 끝낸 활동</h3>
        <Link href={`/users/${username}/timeline`} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          <History className="w-4 h-4" aria-hidden="true" />
          타임라인 크게 보기 (GitHub 활동 포함)
        </Link>
      </div>
      {data.recent.length === 0 ? (
        <p className="text-sm text-gray-500">아직 기록이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {data.recent.map((a) => (
            <ActivityItem key={`${a.id}-${a.goal}-${a.result}`} activity={a} showAuthor={false} onChanged={load} />
          ))}
        </ul>
      )}
    </section>
  )
}
