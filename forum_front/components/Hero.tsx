'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { CalendarDays, NotebookPen, MessagesSquare, ArrowRight } from 'lucide-react'

// 텍스트를 문자 단위로 분할하여 애니메이션하는 컴포넌트
function SplitText({ text, delay = 0, className = '' }: { text: string; delay?: number; className?: string }) {
  const chars = text.split('')
  
  return (
    <span className={className}>
      {chars.map((char, index) => (
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.5,
            delay: delay + index * 0.05,
            ease: [0.22, 1, 0.36, 1],
          }}
          style={{ display: 'inline-block' }}
        >
          {char === ' ' ? '\u00A0' : char}
        </motion.span>
      ))}
    </span>
  )
}

// 페이드 인 애니메이션 컴포넌트
function FadeContent({ children, delay = 0, duration = 1 }: { children: React.ReactNode; delay?: number; duration?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  )
}

export default function Hero() {
  return (
    <section className="bg-gradient-to-br from-primary/10 via-white to-secondary/10 py-14 md:py-16 relative overflow-hidden">
      {/* 배경 애니메이션 효과 */}
      <div className="absolute inset-0 opacity-20">
        <motion.div
          className="absolute top-0 left-1/4 w-72 h-72 bg-primary rounded-full mix-blend-multiply dark:mix-blend-screen filter blur-xl"
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.2, 0.3, 0.2],
          }}
          transition={{
            duration: 4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
        <motion.div
          className="absolute top-0 right-1/4 w-72 h-72 bg-secondary rounded-full mix-blend-multiply dark:mix-blend-screen filter blur-xl"
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.2, 0.3, 0.2],
          }}
          transition={{
            duration: 4,
            delay: 0.7,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
        <motion.div
          className="absolute -bottom-8 left-1/2 w-72 h-72 bg-primary rounded-full mix-blend-multiply dark:mix-blend-screen filter blur-xl"
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.2, 0.3, 0.2],
          }}
          transition={{
            duration: 4,
            delay: 1,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      </div>
      {/* 아래쪽을 페이지 배경으로 자연스럽게 잇는다 */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-white pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-gray-900 mb-5">
            <SplitText text="같이 모여서," delay={0.1} />
            <br />
            <span className="text-primary">
              <SplitText text="각자 코딩하기" delay={0.4} />
            </span>
          </h1>

          <FadeContent delay={0.3} duration={1}>
            <p className="text-lg md:text-xl text-gray-600 mb-7 max-w-2xl mx-auto">
              모각코 일정에 참여하고 오늘의 목표와 결과를 기록하세요.
              <br className="hidden sm:block" />
              혼자 해도, 함께 해도 잔디가 쌓입니다.
            </p>
          </FadeContent>

          <FadeContent delay={0.5} duration={1}>
            <div className="flex flex-wrap justify-center gap-3 mb-7">
              <a
                href="#ongoing-title"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-lg font-medium hover:bg-secondary transition-colors"
              >
                진행 중인 모각코 보기
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <Link
                href="/social-gathering/create"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium hover:border-primary hover:text-primary transition-colors"
              >
                모임 만들기
              </Link>
            </div>
            <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-gray-500">
              <li className="inline-flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-primary" aria-hidden="true" />
                모각코 일정
              </li>
              <li className="inline-flex items-center gap-1.5">
                <NotebookPen className="w-4 h-4 text-primary" aria-hidden="true" />
                목표·결과 기록
              </li>
              <li className="inline-flex items-center gap-1.5">
                <MessagesSquare className="w-4 h-4 text-primary" aria-hidden="true" />
                분야별 토론
              </li>
            </ul>
          </FadeContent>
        </div>
      </div>
    </section>
  )
}

