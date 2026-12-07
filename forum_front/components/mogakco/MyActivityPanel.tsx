'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { MyActivityDTO, SessionDTO } from '@/types/api'
import { activityApi } from '@/services/api'
import Link from 'next/link'
import { Sprout, Flame, Target, UserRound } from 'lucide-react'
import { getUsernameFromToken } from '@/utils/jwt'
import Grass from './Grass'

interface MyActivityPanelProps {
  isAuthenticated: boolean
  onRequireLogin: () => void
  /** 참여 신청한 진행 중 일정. 활동을 이 일정에 연결할 수 있다 */
  joinedOngoing: SessionDTO[]
  /** 활동을 끝내면 피드를 다시 불러오게 알린다 */
  onCompleted: () => void
  /** 바뀌면 다시 불러온다 (피드에서 내 활동을 고치거나 지웠을 때) */
  refreshKey?: number
}


/** 내 기록: 진행 중인 활동(목표 → 결과)과 최근 12주 잔디 */
export default function MyActivityPanel({ isAuthenticated, onRequireLogin, joinedOngoing, onCompleted, refreshKey }: MyActivityPanelProps) {
  const [me, setMe] = useState<MyActivityDTO | null>(null)
  const [goal, setGoal] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const response = await activityApi.getMine()
      if (response.success) setMe(response.data)
    } catch {
      setMe(null)
    }
  }, [])

  useEffect(() => {
    if (isAuthenticated) load()
  }, [isAuthenticated, load, refreshKey])

  const run = async (action: () => Promise<unknown>, after?: () => void) => {
    setBusy(true)
    try {
      await action()
      after?.()
      await load()
    } catch (error: any) {
      alert(error.response?.data?.message || '요청에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  if (!isAuthenticated) {
    return (
      <section className="bg-white border border-gray-200 rounded-xl p-5" aria-labelledby="my-activity-title">
        <h2 id="my-activity-title" className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-2">
          <Sprout className="w-5 h-5 text-green-600" aria-hidden="true" />내 기록
        </h2>
        <p className="text-sm text-gray-600 mb-4">오늘 목표를 적고 끝나면 결과를 남기세요. 혼자 해도, 모각코에서 해도 잔디가 쌓입니다.</p>
        <button type="button" onClick={onRequireLogin} className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-secondary">
          로그인하고 시작하기
        </button>
      </section>
    )
  }

  const current = me?.current
  const myName = getUsernameFromToken()

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5" aria-labelledby="my-activity-title">
      <div className="flex items-baseline justify-between mb-3">
        <h2 id="my-activity-title" className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <Sprout className="w-5 h-5 text-green-600" aria-hidden="true" />내 기록
        </h2>
        {me && (
          <span className="inline-flex items-center gap-3 text-sm text-gray-600">
            {myName && (
              <Link href={`/users/${myName}`} className="inline-flex items-center gap-1 hover:text-primary" title="다른 사람이 보는 내 프로필">
                <UserRound className="w-4 h-4" aria-hidden="true" />내 프로필
              </Link>
            )}
            <span className="inline-flex items-center gap-1">
            <Flame className={`w-4 h-4 ${me.streak > 0 ? 'text-orange-500' : 'text-gray-400'}`} aria-hidden="true" />
            연속 <strong className="text-orange-500">{me.streak}</strong>일
            </span>
          </span>
        )}
      </div>

      {current ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(() => activityApi.complete(current.id, result), () => {
              setResult('')
              onCompleted()
            })
          }}
          className="space-y-2"
        >
          <p className="text-sm text-gray-500">
            진행 중 · {formatDistanceToNow(new Date(current.startedAt), { addSuffix: true, locale: ko })} 시작
            {current.sessionTitle && ` · ${current.sessionTitle}`}
          </p>
          <p className="flex items-start gap-2 font-medium text-gray-900">
            <Target className="w-5 h-5 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            {current.goal}
          </p>
          <label className="block">
            <span className="sr-only">오늘 한 것</span>
            <textarea
              value={result}
              onChange={(e) => setResult(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="오늘 한 것 (선택)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </label>
          <button type="submit" disabled={busy} className="w-full py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
            완료하고 기록하기
          </button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!goal.trim()) return
            run(() => activityApi.start(goal.trim(), sessionId ? Number(sessionId) : undefined), () => setGoal(''))
          }}
          className="space-y-2"
        >
          <label className="block">
            <span className="sr-only">오늘 목표</span>
            <input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={200}
              required
              placeholder="오늘 목표 (예: JPA N+1 문제 해결)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </label>
          <div className="flex gap-2">
            <label className="flex-1">
              <span className="sr-only">어디서 할지</span>
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
              >
                <option value="">혼자 하기</option>
                {joinedOngoing.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.groupName} · {s.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={busy} className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-secondary disabled:opacity-50">
              시작
            </button>
          </div>
        </form>
      )}

      {me && (
        <div className="mt-4 overflow-x-auto">
          <Grass days={me.days} label={`최근 12주 동안 ${me.days.filter((d) => d.count > 0).length}일 활동, 연속 ${me.streak}일`} />
        </div>
      )}
    </section>
  )
}
