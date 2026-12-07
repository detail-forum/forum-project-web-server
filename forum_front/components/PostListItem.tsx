'use client'

import { memo } from 'react'
import Link from 'next/link'
import type { PostListDTO } from '@/types/api'
import { formatDistanceToNow } from 'date-fns'
import { ko } from 'date-fns/locale'
import { MessageSquare, Heart, Eye } from 'lucide-react'

interface PostListItemProps {
  post: PostListDTO
  /** 줄 오른쪽 끝에 붙는 버튼 (내 글 목록의 수정·삭제) */
  actions?: React.ReactNode
}

const timeAgo = (value: string) => {
  try {
    return formatDistanceToNow(new Date(value), { addSuffix: true, locale: ko })
  } catch {
    return value
  }
}

/**
 * 글 목록 한 줄. 제목 링크가 줄 전체를 덮어(after:inset-0) 어디를 눌러도 글로 가고,
 * 모임·태그 링크와 actions는 그 위(z-10)에 있어 따로 눌린다. <a> 안에 버튼을 넣지 않는다.
 */
function PostListItem({ post, actions }: PostListItemProps) {
  const href = post.groupId ? `/social-gathering/${post.groupId}/posts/${post.id}` : `/posts/${post.id}`
  const tags = post.tags ?? []

  return (
    <li className="relative flex items-center gap-4 px-4 py-3 hover:bg-gray-50 transition-colors">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          {post.groupName && (
            <Link
              href={`/social-gathering/${post.groupId}`}
              className="relative z-10 shrink-0 max-w-[10rem] truncate px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-medium hover:bg-primary/20"
              title={post.groupName}
            >
              {post.groupName}
            </Link>
          )}
          <Link href={href} className="min-w-0 truncate font-medium text-gray-900 after:absolute after:inset-0 hover:text-primary">
            {post.title}
          </Link>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
          <span className="font-medium text-gray-700">{post.username}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={post.createDateTime}>{timeAgo(post.createDateTime)}</time>
          {tags.slice(0, 3).map((tag) => (
            <Link
              key={tag}
              href={`/posts-list?tag=${encodeURIComponent(tag)}`}
              className="relative z-10 text-primary hover:underline"
              title={`${tag} 태그로 필터링`}
            >
              #{tag}
            </Link>
          ))}
          {tags.length > 3 && <span>+{tags.length - 3}</span>}
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-3 text-xs text-gray-500">
        <span title="댓글" className="inline-flex items-center gap-1">
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          {post.commentCount ?? 0}<span className="sr-only">개의 댓글</span>
        </span>
        <span title="좋아요" className="hidden sm:inline-flex items-center gap-1">
          <Heart className="w-4 h-4" aria-hidden="true" />
          {post.likeCount ?? 0}<span className="sr-only">개의 좋아요</span>
        </span>
        <span title="조회수" className="hidden sm:inline-flex items-center gap-1">
          <Eye className="w-4 h-4" aria-hidden="true" />
          {(post.views ?? post.Views) ?? 0}<span className="sr-only">회 조회</span>
        </span>
      </div>

      {actions && <div className="relative z-10 shrink-0 flex gap-2">{actions}</div>}
    </li>
  )
}

export default memo(PostListItem)

/** 글 목록 틀. 안에 PostListItem을 넣는다. */
export function PostListFrame({ children }: { children: React.ReactNode }) {
  return <ul className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-200 overflow-hidden">{children}</ul>
}
