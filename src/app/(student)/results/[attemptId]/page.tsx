export const dynamic = 'force-dynamic'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ResultsClient, { type ReviewItem } from './ResultsClient'

export default async function ResultsPage({
  params,
}: {
  params: { attemptId: string }
}) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const [{ data: attempt }, { data: profile }] = await Promise.all([
    supabase
      .from('quiz_attempts')
      .select('*, quiz:quizzes(title, category:categories(name))')
      .eq('id', params.attemptId)
      .eq('user_id', user.id)
      .single(),
    supabase.from('profiles').select('*').eq('id', user.id).single(),
  ])

  if (!attempt) redirect('/home')
  // Correct answers are only revealed once the attempt is submitted.
  if (!attempt.is_completed) redirect(`/quiz/${attempt.quiz_id}?attempt=${attempt.id}`)

  // Build the per-question "Review & Learn" data so students can see the
  // correct answer + a teaching explanation, especially where they were wrong.
  const review: ReviewItem[] = []

  const { data: answers } = await supabase
    .from('user_answers')
    .select('question_id, selected_option_id, typed_answer, is_correct')
    .eq('attempt_id', params.attemptId)

  const questionIds = Array.from(
    new Set((answers ?? []).map((a) => a.question_id).filter(Boolean))
  )

  if (questionIds.length > 0) {
    // Students can't read is_correct / explanation directly; ownership was checked above.
    const { data: questions } = await createAdminClient()
      .from('questions')
      .select('id, text, question_type, explanation, order_index, options(id, text, is_correct, option_label)')
      .in('id', questionIds)

    const questionMap = new Map((questions ?? []).map((q) => [q.id, q]))
    const answerMap = new Map((answers ?? []).map((a) => [a.question_id, a]))

    const ordered = [...(questions ?? [])].sort(
      (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)
    )

    for (const q of ordered) {
      const ans = answerMap.get(q.id)
      const opts = (questionMap.get(q.id)?.options ?? []) as {
        id: string
        text: string
        is_correct: boolean
        option_label: string
      }[]
      const correctOptions = opts.filter((o) => o.is_correct)

      review.push({
        questionId: q.id,
        text: q.text,
        questionType: q.question_type ?? 'mcq',
        explanation: q.explanation ?? null,
        isCorrect: ans?.is_correct ?? false,
        typedAnswer: ans?.typed_answer ?? null,
        selectedOptionId: ans?.selected_option_id ?? null,
        options: opts.map((o) => ({
          id: o.id,
          text: o.text,
          isCorrect: o.is_correct,
        })),
        correctAnswerText:
          q.question_type === 'fill_blank'
            ? correctOptions.map((o) => o.text).join(' / ')
            : correctOptions[0]?.text ?? '',
      })
    }
  }

  return <ResultsClient attempt={attempt} profile={profile} review={review} />
}
