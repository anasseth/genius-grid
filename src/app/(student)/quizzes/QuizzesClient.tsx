'use client'

import { useState } from 'react'
import type { Category, Quiz } from '@/lib/types'
import QuizCard from '@/components/student/QuizCard'
import StartQuizDialog from '@/components/student/StartQuizDialog'

interface Props {
  categories: Category[]
  quizzes: Quiz[]
  userId: string
  initialCategory: string | null
  retakeCountMap: Record<string, number>
}

export default function QuizzesClient({ categories, quizzes, initialCategory, retakeCountMap }: Props) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory)
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null)

  const filteredQuizzes = selectedCategory
    ? quizzes.filter((q) => q.category_id === selectedCategory)
    : quizzes

  const isRetakeLocked = (quiz: Quiz) =>
    quiz.max_retakes > 0 && (retakeCountMap[quiz.id] ?? 0) >= quiz.max_retakes

  const chip = (active: boolean) =>
    `px-5 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
      active
        ? 'bg-primary text-white shadow-md'
        : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-700 border border-gray-100 dark:border-slate-700'
    }`

  return (
    <div className="min-h-full pb-6">
      <div className="px-6 lg:px-10 pt-8 pb-2">
        <h1 className="text-2xl lg:text-3xl font-bold text-slate-800 dark:text-slate-100">Quizzes</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Pick a quiz to see its details before you start.</p>
      </div>

      <div className="px-6 lg:px-10 pt-4">
        {/* Filters: scroll sideways on phones, wrap on wider screens */}
        <div className="flex gap-3 overflow-x-auto no-scrollbar md:flex-wrap md:overflow-visible mb-6 pb-2">
          <button onClick={() => setSelectedCategory(null)} className={chip(selectedCategory === null)}>
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id === selectedCategory ? null : cat.id)}
              className={chip(selectedCategory === cat.id)}
            >
              {cat.icon} {cat.name}
            </button>
          ))}
        </div>

        {filteredQuizzes.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-400 font-medium">No quizzes available yet.</p>
            <p className="text-slate-300 text-sm mt-1">Check back soon!</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredQuizzes.map((quiz) => (
              <QuizCard
                key={quiz.id}
                quiz={quiz}
                retakeCount={retakeCountMap[quiz.id] ?? 0}
                locked={isRetakeLocked(quiz)}
                onStart={() => setSelectedQuiz(quiz)}
              />
            ))}
          </div>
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
