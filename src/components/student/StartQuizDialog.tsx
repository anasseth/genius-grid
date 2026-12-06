'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, FileText, RefreshCw, Timer, X, AlertCircle } from 'lucide-react'
import type { Quiz } from '@/lib/types'
import { createClient } from '@/lib/supabase/client'
import { quizStats } from './QuizCard'

const ERRORS: Record<string, string> = {
  retake_limit_reached: "You've used all your attempts for this quiz.",
  quiz_not_found: 'This quiz is no longer available.',
  quiz_has_no_questions: "This quiz doesn't have any questions yet.",
}

// Confirms before starting: an attempt counts as soon as it starts, and some quizzes allow only one.
export default function StartQuizDialog({
  quiz,
  retakeCount,
  onClose,
}: {
  quiz: Quiz
  retakeCount?: number
  onClose: () => void
}) {
  const router = useRouter()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { perAttempt, totalTime } = quizStats(quiz)
  const limited = quiz.max_retakes > 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !starting && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, starting])

  const start = async () => {
    setStarting(true)
    setError(null)
    // Server picks and orders the questions and enforces the retake limit.
    const { data: attemptId, error: rpcError } = await createClient().rpc('start_quiz_attempt', { p_quiz_id: quiz.id })
    if (rpcError || !attemptId) {
      const key = Object.keys(ERRORS).find((k) => rpcError?.message.includes(k))
      setError(key ? ERRORS[key] : 'Could not start the quiz. Please try again.')
      setStarting(false)
      return
    }
    router.push(`/quiz/${quiz.id}?attempt=${attemptId}`)
  }

  const facts = [
    { icon: FileText, label: 'Questions', value: `${perAttempt}` },
    { icon: Timer, label: 'Per question', value: `${quiz.time_per_question}s` },
    { icon: Clock, label: 'Total time', value: `${totalTime} min` },
    {
      icon: RefreshCw,
      label: 'Attempts',
      value: !limited ? 'Unlimited' : retakeCount === undefined ? `${quiz.max_retakes} allowed` : `${Math.max(quiz.max_retakes - retakeCount, 0)} of ${quiz.max_retakes} left`,
    },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-6"
      onClick={() => !starting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-quiz-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-slate-800 rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-8 sm:pb-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${quiz.category?.color ?? 'bg-pink-100'} text-primary`}>
              {quiz.category?.name ?? 'General'}
            </span>
            <h2 id="start-quiz-title" className="mt-2 text-xl font-bold text-slate-800 dark:text-slate-100 leading-tight">
              {quiz.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={starting}
            aria-label="Close"
            className="p-2 -mr-2 -mt-1 rounded-full text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-5">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="bg-appbg dark:bg-slate-700/60 rounded-2xl p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Icon className="w-3.5 h-3.5" /> {label}
              </div>
              <div className="mt-1 font-bold text-slate-800 dark:text-slate-100">{value}</div>
            </div>
          ))}
        </div>

        <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-1.5 mb-6 list-disc pl-5">
          <li>One question at a time. You can&apos;t go back to earlier questions.</li>
          <li>When the timer runs out, the quiz moves on to the next question.</li>
          <li>The attempt counts as soon as you start.</li>
        </ul>

        {error && (
          <div role="alert" className="flex items-center gap-2 bg-red-50 text-red-600 border border-red-100 rounded-xl px-4 py-3 mb-4 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={starting}
            className="flex-1 py-3.5 rounded-2xl font-bold bg-gray-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-600"
          >
            Cancel
          </button>
          <button
            onClick={start}
            disabled={starting}
            autoFocus
            className="flex-[2] py-3.5 rounded-2xl font-bold bg-primary text-white shadow-soft hover:bg-primaryHover disabled:opacity-70"
          >
            {starting ? 'Starting…' : 'Start quiz'}
          </button>
        </div>
      </div>
    </div>
  )
}
