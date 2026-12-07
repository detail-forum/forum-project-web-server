'use client'

import { useEffect, useState } from 'react'
import { CircleCheck } from 'lucide-react'
import { authApi, gitHubStartUrl, GITHUB_ERRORS } from '@/services/api'

/** 설정 화면의 GitHub 계정 연결. 연결하면 타임라인에 GitHub 활동이 함께 보인다. */
export default function GitHubAccount({ githubLogin }: { githubLogin: string | null }) {
  const [enabled, setEnabled] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    authApi
      .getGitHubStatus()
      .then((r) => setEnabled(r.success && r.data.enabled))
      .catch(() => setEnabled(false))
    // GitHub에서 돌아오면 ?github=linked 또는 ?error=코드 가 붙어 온다.
    const params = new URLSearchParams(window.location.search)
    if (params.get('github') === 'linked') setNotice({ ok: true, text: 'GitHub 계정을 연결했습니다.' })
    const error = params.get('error')
    if (error) setNotice({ ok: false, text: GITHUB_ERRORS[error] ?? GITHUB_ERRORS.failed })
  }, [])

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-6 mb-6" aria-labelledby="github-account-title">
      <h2 id="github-account-title" className="text-xl font-semibold text-gray-900 mb-2">
        GitHub 계정
      </h2>
      <p className="text-sm text-gray-600 mb-4">연결하면 GitHub로 로그인할 수 있고, 타임라인에 GitHub 공개 활동(push·PR)이 함께 보입니다.</p>
      {notice && (
        <p role="status" className={`text-sm mb-4 ${notice.ok ? 'text-green-600' : 'text-red-500'}`}>
          {notice.text}
        </p>
      )}
      {githubLogin ? (
        <p className="inline-flex items-center gap-2 text-gray-800">
          <CircleCheck className="w-5 h-5 text-green-600" aria-hidden="true" />
          <a href={`https://github.com/${githubLogin}`} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-primary">
            @{githubLogin}
          </a>
          연결됨
        </p>
      ) : enabled ? (
        <a
          href={gitHubStartUrl('link')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-700 transition-colors"
        >
          GitHub 계정 연결
        </a>
      ) : (
        <p className="text-sm text-gray-500">GitHub 연결은 아직 준비 중입니다.</p>
      )}
    </section>
  )
}
