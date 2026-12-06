'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Search, Gem, ChevronRight } from 'lucide-react'
import type { Profile, Category, Quiz, QuizAttempt } from '@/lib/types'
import QuizCard from '@/components/student/QuizCard'
import StartQuizDialog from '@/components/student/StartQuizDialog'

interface Props {
  profile: Profile | null
  categories: Category[]
  quizzes: Quiz[]
  recentAttempts: QuizAttempt[]
  retakeCountMap: Record<string, number>
}

export default function HomeClient({ profile, categories, quizzes, recentAttempts, retakeCountMap }: Props) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null)

  const displayName = profile?.full_name?.split(' ')[0] ?? 'there'
  const avatarSeed = profile?.avatar_seed ?? profile?.email ?? 'default'
  const isLocked = (q: Quiz) => q.max_retakes > 0 && (retakeCountMap[q.id] ?? 0) >= q.max_retakes

  const filteredQuizzes = search
    ? quizzes.filter((q) =>
        q.title.toLowerCase().includes(search.toLowerCase()) ||
        q.category?.name.toLowerCase().includes(search.toLowerCase())
      )
    : []

  const sectionTitle = 'text-lg font-bold text-slate-800 dark:text-slate-100'

  return (
    <div className="min-h-full pb-6">
      <div className="px-6 lg:px-10 pt-8 pb-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-full bg-pink-100 p-0.5 border-2 border-white shadow-sm overflow-hidden">
              <Image
                src={`https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(avatarSeed)}&backgroundColor=fce7f3`}
                alt=""
                width={48}
                height={48}
                className="w-full h-full object-cover"
                unoptimized
              />
            </div>
            <div>
              <h1 className="text-lg lg:text-2xl font-bold text-slate-800 dark:text-slate-100 leading-tight">
                Hi, {displayName}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Ready to play</p>
            </div>
          </div>
          <div
            className="flex items-center space-x-1.5 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-full shadow-sm border border-gray-100 dark:border-slate-700"
            aria-label={`${profile?.points ?? 0} points`}
          >
            <Gem className="w-4 h-4 text-pink-400 fill-pink-100" />
            <span className="text-sm font-bold text-primary dark:text-violet-300">{profile?.points ?? 0}</span>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-8 shadow-sm">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400" />
          </div>
          <input
            type="search"
            aria-label="Search quizzes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="block w-full pl-11 pr-4 py-3.5 bg-white dark:bg-slate-800 border-0 rounded-2xl text-slate-800 dark:text-slate-100 placeholder-gray-400 focus:ring-2 focus:ring-primary focus:outline-none transition-shadow text-sm font-medium"
            placeholder="Search for a quiz"
          />
        </div>

        {/* Search Results */}
        {search && (
          <div className="mb-8">
            {filteredQuizzes.length === 0 ? (
              <p className="text-slate-400 text-sm text-center py-4">No quizzes found</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredQuizzes.map((quiz) => (
                  <QuizCard
                    key={quiz.id}
                    quiz={quiz}
                    retakeCount={retakeCountMap[quiz.id] ?? 0}
                    locked={isLocked(quiz)}
                    onStart={() => setSelectedQuiz(quiz)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {!search && (
          <>
            {/* Banner */}
            <div className="relative bg-primary rounded-3xl p-6 lg:p-8 mb-8 overflow-hidden shadow-soft">
              <div className="absolute -right-10 -bottom-10 w-40 h-40 bg-white/10 rounded-full blur-xl" />
              <div className="absolute right-10 -top-10 w-24 h-24 bg-white/5 rounded-full blur-lg" />
              <div className="relative z-10">
                <h2 className="text-2xl lg:text-3xl font-bold text-white mb-1">Ready to Test Yourself?</h2>
                <p className="text-white/80 text-sm mb-5 font-medium">Take a quiz and see where you stand</p>
                <button
                  onClick={() => router.push('/quizzes')}
                  className="bg-white text-primary px-5 py-2.5 rounded-xl font-bold text-sm flex items-center hover:bg-gray-50 transition-colors active:scale-95"
                >
                  Browse quizzes <ChevronRight className="w-4 h-4 ml-1" strokeWidth={3} />
                </button>
              </div>
            </div>

            {/* Available quizzes */}
            {quizzes.length > 0 && (
              <div className="mb-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className={sectionTitle}>Available quizzes</h3>
                  <Link href="/quizzes" className="text-sm font-bold text-primary dark:text-violet-300 hover:text-primaryHover">
                    See all
                  </Link>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {quizzes.slice(0, 4).map((quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      retakeCount={retakeCountMap[quiz.id] ?? 0}
                      locked={isLocked(quiz)}
                      onStart={() => setSelectedQuiz(quiz)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Categories: scroll sideways on phones, grid on wider screens */}
            {categories.length > 0 && (
              <div className="mb-8">
                <h3 className={`${sectionTitle} mb-4`}>Categories</h3>
                <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 -mx-6 px-6 md:mx-0 md:px-0 md:grid md:grid-cols-3 lg:grid-cols-6 md:overflow-visible">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/quizzes?category=${cat.id}`}
                      className={`${cat.color} min-w-[120px] h-28 rounded-3xl p-4 flex flex-col items-start justify-between relative overflow-hidden transition-transform active:scale-95 hover:shadow-md`}
                    >
                      <span className="font-bold text-primary z-10 leading-tight">{cat.name}</span>
                      <span aria-hidden className="absolute -bottom-2 -right-2 text-5xl opacity-50 grayscale mix-blend-multiply">
                        {cat.icon}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Attempts */}
            <div>
              <h3 className={`${sectionTitle} mb-4`}>Recent</h3>
              {recentAttempts.length === 0 ? (
                <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl text-center shadow-sm border border-gray-50 dark:border-slate-700">
                  <p className="text-slate-400 text-sm">No quizzes taken yet. Start one now!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentAttempts.map((attempt) => {
                    const quiz = (attempt as any).quiz
                    const href = attempt.is_completed
                      ? `/results/${attempt.id}`
                      : `/quiz/${attempt.quiz_id}?attempt=${attempt.id}`
                    return (
                      <Link
                        key={attempt.id}
                        href={href}
                        className="bg-white dark:bg-slate-800 p-4 rounded-2xl flex items-center justify-between gap-3 shadow-sm border border-gray-50 dark:border-slate-700 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className={`w-12 h-12 rounded-xl ${quiz?.category?.color ?? 'bg-blue-50'} flex items-center justify-center text-2xl flex-shrink-0`}>
                            {quiz?.category?.icon ?? '📚'}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{quiz?.title}</h4>
                            <p className="text-xs text-slate-500 font-medium mt-0.5">
                              {attempt.is_completed
                                ? `Score ${attempt.score ?? 0}/${attempt.total_questions ?? 0}`
                                : `${attempt.total_questions ?? attempt.question_ids?.length ?? 0} questions`}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold flex-shrink-0 ${
                            attempt.is_completed ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-500'
                          }`}
                        >
                          {attempt.is_completed ? 'View results' : 'Resume'}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {selectedQuiz && (
        <StartQuizDialog
          quiz={selectedQuiz}
          retakeCount={retakeCountMap[selectedQuiz.id] ?? 0}
          onClose={() => setSelectedQuiz(null)}
        />
      )}
    </div>
  )
}
