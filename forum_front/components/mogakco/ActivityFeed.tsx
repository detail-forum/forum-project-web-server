'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { ActivityDTO } from '@/types/api'
import { activityApi } from '@/services/api'
import { getUsernameFromToken } from '@/utils/jwt'
import { Activity, Target, CircleCheck, Pencil, Trash2 } from 'lucide-react'

const SHOWN = 6
const inputClass = 'w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent'

interface ActivityItemProps {
  activity: ActivityDTO
  /** 프로필에서는 작성자를 숨긴다 */
  showAuthor?: boolean
  /** 주면 내 활동에 수정·삭제 버튼이 생기고, 바꾼 뒤 이 함수로 목록을 다시 불러오게 한다 */
  onChanged?: () => void
}

/** 활동 한 줄: 목표, 결과, 어디서(모임·개인)·언제. 내 활동이면 글을 고치거나 지울 수 있다. */
export function ActivityItem({ activity: a, showAuthor = true, onChanged }: ActivityItemProps) {
  const [editing, setEditing] = useState(false)
  const [goal, setGoal] = useState(a.goal)
  const [result, setResult] = useState(a.result ?? '')
  const [busy, setBusy] = useState(false)
  const mine = !!onChanged && getUsernameFromToken() === a.username

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await action()
      setEditing(false)
      onChanged?.()
    } catch (error: any) {
      alert(error.response?.data?.message || '요청에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    return (
      <li className="py-3">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (goal.trim()) run(() => activityApi.update(a.id, goal.trim(), result))
          }}
        >
          <label className="block">
            <span className="sr-only">목표</span>
            <input value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} required className={inputClass} />
          </label>
          {a.completedAt && (
            <label className="block">
              <span className="sr-only">결과</span>
              <textarea value={result} onChange={(e) => setResult(e.target.value)} maxLength={500} rows={2} placeholder="결과 (선택)" className={inputClass} />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setGoal(a.goal)
                setResult(a.result ?? '')
                setEditing(false)
              }}
              className="px-3 py-1 text-sm text-gray-600 rounded-lg hover:bg-gray-100"
            >
              취소
            </button>
            <button type="submit" disabled={busy} className="px-3 py-1 text-sm bg-primary text-white rounded-lg hover:bg-secondary disabled:opacity-50">
              저장
            </button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className="py-3 group">
      <div className="flex items-start gap-2">
        <p className="flex-1 min-w-0 flex items-start gap-1.5 text-sm text-gray-900">
          <Target className="w-4 h-4 mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0">
            {showAuthor && (
              <>
                <Link href={`/users/${a.username}`} className="font-semibold hover:text-primary">
                  {a.nickname}
                </Link>{' '}
              </>
            )}
            <span className="text-gray-700">{a.goal}</span>
          </span>
        </p>
        {mine && (
          <div className="shrink-0 flex gap-1">
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label="활동 수정"
              title="수정"
              className="p-1 text-gray-400 rounded hover:text-primary hover:bg-gray-100"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => confirm('이 활동 기록을 지울까요? 잔디에서도 빠집니다.') && run(() => activityApi.remove(a.id))}
              aria-label="활동 삭제"
              title="삭제"
              className="p-1 text-gray-400 rounded hover:text-red-500 hover:bg-gray-100 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {a.result && (
        <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-600">
          <CircleCheck className="w-4 h-4 mt-0.5 shrink-0 text-green-600" aria-hidden="true" />
          <span className="whitespace-pre-wrap">{a.result}</span>
        </p>
      )}
      <p className="mt-1 pl-5 text-xs text-gray-400">
        {a.groupId ? (
          <Link href={`/social-gathering/${a.groupId}`} className="hover:text-primary">
            {a.groupName}
          </Link>
        ) : (
          '개인'
        )}
        {a.completedAt && ` · ${formatDistanceToNow(new Date(a.completedAt), { addSuffix: true, locale: ko })}`}
      </p>
    </li>
  )
}

interface ActivityFeedProps {
  /** 바뀌면 다시 불러온다 (내가 활동을 끝냈을 때) */
  refreshKey: number
  /** 내가 피드에서 활동을 고치거나 지웠을 때 (내 기록 잔디도 다시 불러오게) */
  onChanged?: () => void
}

/** 최근에 끝난 활동 (최대 SHOWN개) */
export default function ActivityFeed({ refreshKey, onChanged }: ActivityFeedProps) {
  const [items, setItems] = useState<ActivityDTO[] | null>(null)

  const load = useCallback(() => {
    activityApi
      .getFeed()
      .then((response) => setItems(response.success ? response.data.slice(0, SHOWN) : []))
      .catch(() => setItems([]))
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  return (
    <section className="bg-white border border-gray-200 rounded-xl p-5" aria-labelledby="feed-title">
      <h2 id="feed-title" className="flex items-center gap-2 text-lg font-bold text-gray-900 mb-3">
        <Activity className="w-5 h-5 text-primary" aria-hidden="true" />최근 활동
      </h2>
      {items === null ? (
        <p className="text-sm text-gray-500">불러오는 중...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">아직 기록된 활동이 없습니다. 첫 기록을 남겨 보세요!</p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {items.map((a) => (
            <ActivityItem
              key={`${a.id}-${a.goal}-${a.result}`}
              activity={a}
              onChanged={() => {
                load()
                onChanged?.()
              }}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
