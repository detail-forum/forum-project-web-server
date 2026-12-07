'use client'

import { useEffect, useState, useCallback } from 'react'
import { postApi } from '@/services/api'
import type { PostListDTO } from '@/types/api'
import Link from 'next/link'
import PostListItem, { PostListFrame } from './PostListItem'
import { PostListSkeleton } from './SkeletonLoader'
import { MessagesSquare, ArrowRight } from 'lucide-react'

export default function RecentPosts() {
  const [posts, setPosts] = useState<PostListDTO[]>([])
  const [loading, setLoading] = useState(true)

  const fetchPosts = useCallback(async () => {
    try {
      setLoading(true)
      const response = await postApi.getPostList(0, 5, 'RESENT')
      if (response.success && response.data) {
        setPosts(response.data.content || [])
      }
    } catch (error) {
      console.error('게시글 목록 조회 실패:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPosts()
  }, [fetchPosts])

  return (
    <section aria-labelledby="recent-posts-title">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 id="recent-posts-title" className="flex items-center gap-2 text-xl font-bold text-gray-900">
          <MessagesSquare className="w-5 h-5 text-primary" aria-hidden="true" />
          최신 토론
        </h2>
        <Link href="/posts-list" prefetch={true} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-primary">
          전체 보기 <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <PostListSkeleton />
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-gray-500">아직 게시글이 없습니다.</div>
      ) : (
        <PostListFrame>
          {posts.map((post) => (
            <PostListItem key={post.id} post={post} />
          ))}
        </PostListFrame>
      )}
    </section>
  )
}

