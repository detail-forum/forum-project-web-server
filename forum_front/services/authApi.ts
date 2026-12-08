import type {
  ApiResponse,
  LoginRequest,
  RegisterRequest,
  LoginResponse,
  RefreshTokenRequest,
} from '@/types/api'
import { logout } from '@/store/slices/authSlice'
import { apiClient, API_BASE_URL } from './apiClient'

/** GitHub 로그인 흐름이 실패했을 때 서버가 ?error= 로 붙여 보내는 코드 */
export const GITHUB_ERRORS: Record<string, string> = {
  disabled: 'GitHub 로그인이 아직 설정되지 않았습니다.',
  denied: 'GitHub에서 허용하지 않았습니다.',
  state: '요청이 만료됐거나 올바르지 않습니다. 다시 시도해 주세요.',
  taken: '이 GitHub 계정은 이미 다른 계정에 연결되어 있습니다.',
  suspended: '정지된 계정입니다.',
  login: '로그인이 풀렸습니다. 다시 로그인한 뒤 연결해 주세요.',
  failed: 'GitHub와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.',
}

export interface GitHubSignupInfo {
  login: string
  htmlUrl: string
  email: string
  emailTaken: boolean
}

/** GitHub 인증 화면으로 가는 주소. login: 로그인·가입, link: 지금 계정에 연결 */
export const gitHubStartUrl = (mode: 'login' | 'link') => `${API_BASE_URL}/auth/github/start?mode=${mode}`

// Auth API
export const authApi = {
  getCurrentUser: async (): Promise<ApiResponse<import('@/types/api').User>> => {
    const response = await apiClient.get<ApiResponse<import('@/types/api').User>>('/auth/me')
    return response.data
  },

  updateProfile: async (data: import('@/types/api').UpdateProfile): Promise<ApiResponse<void>> => {
    const response = await apiClient.patch<ApiResponse<void>>('/auth/profile', data)
    return response.data
  },

  changePassword: async (data: import('@/types/api').ChangePassword): Promise<ApiResponse<void>> => {
    const response = await apiClient.patch<ApiResponse<void>>('/auth/password', data)
    return response.data
  },

  deleteAccount: async (): Promise<ApiResponse<void>> => {
    const response = await apiClient.delete<ApiResponse<void>>('/auth/account')
    return response.data
  },
  login: (data: LoginRequest) =>
    apiClient.post<ApiResponse<LoginResponse>>('/auth/login', data).then(r => r.data),

  register: (data: RegisterRequest) =>
    apiClient.post<ApiResponse<void>>('/auth/register', data).then(r => r.data),

  verifyEmail: async (token: string): Promise<ApiResponse<void>> => {
    const response = await apiClient.get<ApiResponse<void>>(`/auth/verify-email?token=${encodeURIComponent(token)}`)
    return response.data
  },

  resendVerificationEmail: async (email: string): Promise<ApiResponse<void>> => {
    const response = await apiClient.post<ApiResponse<void>>(`/auth/resend-verification?email=${encodeURIComponent(email)}`)
    return response.data
  },

  requestPasswordReset: (email: string) =>
    apiClient.post<ApiResponse<void>>('/auth/password-reset/request', { email }).then(r => r.data),

  resetPassword: (token: string, newPassword: string) =>
    apiClient.post<ApiResponse<void>>('/auth/password-reset/confirm', { token, newPassword }).then(r => r.data),

  refreshToken: (data: RefreshTokenRequest) =>
    apiClient.post<ApiResponse<LoginResponse>>('/auth/refresh', data).then(r => r.data),
  
  /** OAuth 앱이 설정돼 있어야 GitHub 로그인 버튼을 보여 준다 */
  getGitHubStatus: async (): Promise<ApiResponse<{ enabled: boolean }>> =>
    (await apiClient.get<ApiResponse<{ enabled: boolean }>>('/auth/github/status')).data,

  /** 아이디 고르기 화면: 가입 중인 GitHub 계정 */
  /** email: 가입에 쓸 GitHub 이메일(없으면 ''), emailTaken: 그 이메일로 이미 가입된 다른 계정이 있음 */
  getGitHubSignupInfo: async (): Promise<ApiResponse<GitHubSignupInfo>> =>
    (await apiClient.get<ApiResponse<GitHubSignupInfo>>('/auth/github/signup-info')).data,

  gitHubSignup: async (username: string, nickname: string): Promise<ApiResponse<LoginResponse>> =>
    (await apiClient.post<ApiResponse<LoginResponse>>('/auth/github/signup', { username, nickname })).data,

  verifyAuth: async (): Promise<ApiResponse<LoginResponse>> => {
    const response = await apiClient.get<ApiResponse<LoginResponse>>('/auth/verify')
    return response.data
  },
  
  logout: async (): Promise<ApiResponse<void>> => {
    const response = await apiClient.post<ApiResponse<void>>('/auth/logout')
    return response.data
  },
}
