'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SessionDTO } from '@/types/api'
import { sessionApi } from '@/services/api'
import SessionCard from './SessionCard'

interface GroupSessionsProps {
  groupId: number
  isAdmin: boolean
  isAuthenticated: boolean
  onRequireLogin: () => void
  /** 참여 신청하면 모임에도 가입되므로 모임 정보를 다시 불러오게 한다 */
  onChanged: () => void
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent'

/** 모임 상세의 모각코 일정: 목록과 (관리자용) 일정 만들기 */
export default function GroupSessions({ groupId, isAdmin, isAuthenticated, onRequireLogin, onChanged }: GroupSessionsProps) {
  const [sessions, setSessions] = useState<SessionDTO[]>([])
  const [form, setForm] = useState({ title: '', startAt: '', endAt: '', place: '', capacity: '' })
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    sessionApi
      .getGroupSessions(groupId)
      .then((response) => response.success && setSessions(response.data))
      .catch(() => setSessions([]))
  }, [groupId])

  useEffect(() => {
    load()
  }, [load, isAuthenticated])

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }))

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await sessionApi.createSession(groupId, {
        title: form.title,
        startAt: form.startAt,
        endAt: form.endAt,
        place: form.place || undefined,
        capacity: form.capacity ? Number(form.capacity) : undefined,
      })
      setForm({ title: '', startAt: '', endAt: '', place: '', capacity: '' })
      setShowForm(false)
      load()
    } catch (error: any) {
      alert(error.response?.data?.message || '일정을 만들지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="mb-8" aria-labelledby="group-sessions-title">
      <div className="flex items-center justify-between mb-4">
        <h2 id="group-sessions-title" className="text-2xl font-bold">모각코 일정</h2>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-secondary text-sm"
          >
            {showForm ? '닫기' : '+ 일정 만들기'}
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 p-4 border border-gray-200 rounded-xl bg-gray-50">
          <label className="sm:col-span-2">
            <span className="block text-sm font-medium text-gray-700 mb-1">제목</span>
            <input required maxLength={100} value={form.title} onChange={set('title')} placeholder="화요일 밤 백엔드 모각코" className={inputClass} />
          </label>
          <label>
            <span className="block text-sm font-medium text-gray-700 mb-1">시작</span>
            <input required type="datetime-local" value={form.startAt} onChange={set('startAt')} className={inputClass} />
          </label>
          <label>
            <span className="block text-sm font-medium text-gray-700 mb-1">끝</span>
            <input required type="datetime-local" value={form.endAt} onChange={set('endAt')} className={inputClass} />
          </label>
          <label>
            <span className="block text-sm font-medium text-gray-700 mb-1">장소 또는 온라인 링크</span>
            <input maxLength={500} value={form.place} onChange={set('place')} placeholder="https://meet.google.com/..." className={inputClass} />
          </label>
          <label>
            <span className="block text-sm font-medium text-gray-700 mb-1">정원 (비우면 제한 없음)</span>
            <input type="number" min={1} value={form.capacity} onChange={set('capacity')} className={inputClass} />
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving} className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-secondary disabled:opacity-50">
              {saving ? '만드는 중...' : '일정 만들기'}
            </button>
          </div>
        </form>
      )}

      {sessions.length === 0 ? (
        <p className="text-gray-500">예정된 일정이 없습니다.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sessions.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              isAuthenticated={isAuthenticated}
              onRequireLogin={onRequireLogin}
              onChanged={() => {
                load()
                onChanged()
              }}
              canDelete={isAdmin}
            />
          ))}
        </div>
      )}
    </section>
  )
}
