import type { ApiResponse, SessionDTO, CreateSessionDTO, ActivityDTO, MyActivityDTO, UserActivityDTO, TimelineDTO } from '@/types/api'
import { apiClient } from './apiClient'

// 모각코 일정
export const sessionApi = {
  getOpenSessions: async (days = 7): Promise<ApiResponse<SessionDTO[]>> =>
    (await apiClient.get<ApiResponse<SessionDTO[]>>('/sessions', { params: { days } })).data,

  getGroupSessions: async (groupId: number): Promise<ApiResponse<SessionDTO[]>> =>
    (await apiClient.get<ApiResponse<SessionDTO[]>>(`/group/${groupId}/sessions`)).data,

  createSession: async (groupId: number, data: CreateSessionDTO): Promise<ApiResponse<number>> =>
    (await apiClient.post<ApiResponse<number>>(`/group/${groupId}/sessions`, data)).data,

  deleteSession: async (sessionId: number): Promise<ApiResponse<void>> =>
    (await apiClient.delete<ApiResponse<void>>(`/sessions/${sessionId}`)).data,

  join: async (sessionId: number): Promise<ApiResponse<void>> =>
    (await apiClient.post<ApiResponse<void>>(`/sessions/${sessionId}/participants`)).data,

  leave: async (sessionId: number): Promise<ApiResponse<void>> =>
    (await apiClient.delete<ApiResponse<void>>(`/sessions/${sessionId}/participants`)).data,
}

// 활동 기록
export const activityApi = {
  start: async (goal: string, sessionId?: number): Promise<ApiResponse<number>> =>
    (await apiClient.post<ApiResponse<number>>('/activities', { goal, sessionId })).data,

  complete: async (activityId: number, result: string): Promise<ApiResponse<void>> =>
    (await apiClient.post<ApiResponse<void>>(`/activities/${activityId}/complete`, { result })).data,

  /** 글만 고친다 (목표, 끝난 활동이면 결과) */
  update: async (activityId: number, goal: string, result: string): Promise<ApiResponse<void>> =>
    (await apiClient.patch<ApiResponse<void>>(`/activities/${activityId}`, { goal, result })).data,

  remove: async (activityId: number): Promise<ApiResponse<void>> =>
    (await apiClient.delete<ApiResponse<void>>(`/activities/${activityId}`)).data,

  getMine: async (): Promise<ApiResponse<MyActivityDTO>> =>
    (await apiClient.get<ApiResponse<MyActivityDTO>>('/activities/me')).data,

  getUser: async (username: string): Promise<ApiResponse<UserActivityDTO>> =>
    (await apiClient.get<ApiResponse<UserActivityDTO>>(`/activities/users/${encodeURIComponent(username)}`)).data,

  getTimeline: async (username: string): Promise<ApiResponse<TimelineDTO>> =>
    (await apiClient.get<ApiResponse<TimelineDTO>>(`/activities/users/${encodeURIComponent(username)}/timeline`)).data,

  getFeed: async (): Promise<ApiResponse<ActivityDTO[]>> =>
    (await apiClient.get<ApiResponse<ActivityDTO[]>>('/activities/feed')).data,
}
