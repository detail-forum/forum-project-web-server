'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useDispatch } from 'react-redux'
import { setCredentials } from '@/store/slices/authSlice'
import { authApi, gitHubStartUrl, GITHUB_ERRORS, type GitHubSignupInfo } from '@/services/api'

// 서버와 같은 규칙: 주소(/users/아이디)에 들어가므로 영문·숫자·-·_ 3~30자
const USERNAME = /^[A-Za-z0-9_-]{3,30}$/

/** GitHub 아이디를 규칙에 맞게 다듬어 기본값으로 준다 */
const suggest = (login: string) => {
  const cleaned = login.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30)
  return cleaned.length >= 3 ? cleaned : cleaned.padEnd(3, '_')
}

/** GitHub로 처음 들어온 사람이 아이디와 닉네임을 직접 고르는 화면. GitHub 로그인 오류도 여기서 보여 준다. */
export default function GitHubSignupPage() {
  const router = useRouter()
  const dispatch = useDispatch()
  const [gitHub, setGitHub] = useState<GitHubSignupInfo | null>(null)
  const [username, setUsername] = useState('')
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error')
    if (code) {
      setFatal(GITHUB_ERRORS[code] ?? GITHUB_ERRORS.failed)
      return
    }
    authApi
      .getGitHubSignupInfo()
      .then((r) => {
        setGitHub(r.data)
        setUsername(suggest(r.data.login))
        setNickname(r.data.login.slice(0, 15))
      })
      .catch((err) => setFatal(err.response?.data?.message || GITHUB_ERRORS.failed))
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!USERNAME.test(username)) {
      setError('아이디는 영문, 숫자, -, _ 로 3~30자여야 합니다.')
      return
    }
    setSaving(true)
    try {
      const response = await authApi.gitHubSignup(username, nickname.trim())
      dispatch(setCredentials({ accessToken: response.data.accessToken, refreshToken: response.data.refreshToken }))
      router.replace('/')
    } catch (err: any) {
      setError(err.response?.data?.message || '가입하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent'

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">GitHub로 가입</h1>

        {fatal ? (
          <>
            <p role="alert" className="text-red-500 mb-6">
              {fatal}
            </p>
            <div className="flex gap-2">
              <a href={gitHubStartUrl('login')} className="flex-1 py-2.5 text-center bg-gray-900 text-white rounded-lg hover:bg-gray-700">
                GitHub로 다시 시도
              </a>
              <Link href="/" className="flex-1 py-2.5 text-center border border-gray-300 rounded-lg hover:border-primary">
                홈으로
              </Link>
            </div>
          </>
        ) : !gitHub ? (
          <p className="text-gray-500">불러오는 중...</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-gray-600">
              GitHub{' '}
              <a href={gitHub.htmlUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-gray-900 hover:text-primary">
                @{gitHub.login}
              </a>{' '}
              계정으로 가입합니다. 이 사이트에서 쓸 아이디와 닉네임을 정해 주세요.
            </p>
            {gitHub.emailTaken ? (
              <p role="status" className="text-sm text-amber-600 bg-amber-50 rounded-lg p-3">
                GitHub 이메일({gitHub.email})로 이미 가입된 계정이 있습니다. 그 계정이 본인 것이라면 그 계정으로 로그인한 뒤
                설정 → GitHub 계정 연결을 쓰세요. 그대로 가입하면 이메일 없이 새 계정이 만들어집니다.
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                이메일: {gitHub.email || '없음 (GitHub에 인증된 이메일이 없습니다)'}
              </p>
            )}
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">아이디</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9_\-]{3,30}"
                autoComplete="username"
                className={inputClass}
                aria-describedby="username-help"
              />
              <span id="username-help" className="block mt-1 text-xs text-gray-500">
                영문, 숫자, -, _ 로 3~30자. 프로필 주소(/users/아이디)가 됩니다.
              </span>
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">닉네임</span>
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} required maxLength={15} className={inputClass} />
            </label>
            {error && (
              <p role="alert" className="text-red-500 text-sm">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-primary text-white rounded-lg font-medium hover:bg-secondary disabled:opacity-50"
            >
              {saving ? '가입 중...' : '가입하기'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
