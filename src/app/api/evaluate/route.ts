import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

function createAnonClient() {
  const cookieStore = cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(toSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try { toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options as Parameters<typeof cookieStore.set>[2])) } catch { /* no-op in RSC */ }
        },
      },
    }
  )
}

function createAdminClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } }
  )
}

export async function POST(req: NextRequest) {
  // 1. Parse body
  let attemptId: string
  try {
    const body = await req.json()
    if (!body?.attemptId || typeof body.attemptId !== 'string') {
      return NextResponse.json({ error: 'attemptId is required' }, { status: 400 })
    }
    attemptId = body.attemptId
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  // 2. Verify authenticated user
  const anonClient = createAnonClient()
  const { data: { user }, error: authError } = await anonClient.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // 3. Use admin client for all subsequent queries (bypasses RLS for scoring)
  const admin = createAdminClient()

  // 4. Fetch the attempt, verify ownership, and guard against double-submission
  const { data: attempt, error: attemptError } = await admin
    .from('quiz_attempts')
    .select('id, user_id, total_questions, is_completed')
    .eq('id', attemptId)
    .single()

  if (attemptError || !attempt) {
    return NextResponse.json({ error: 'Attempt not found' }, { status: 404 })
  }
  if (attempt.user_id !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (attempt.is_completed) {
    return NextResponse.json({ error: 'Attempt already completed' }, { status: 409 })
  }

  // 5. Fetch all answers submitted for this attempt (include typed_answer and question_id)
  const { data: userAnswers, error: answersError } = await admin
    .from('user_answers')
    .select('id, question_id, selected_option_id, typed_answer')
    .eq('attempt_id', attemptId)

  if (answersError) {
    return NextResponse.json({ error: 'Failed to fetch answers' }, { status: 500 })
  }

  const answers = userAnswers ?? []

  // 6. Fetch question types for all answered questions
  const questionIds = Array.from(new Set(answers.map((a) => a.question_id).filter(Boolean)))
  let questionTypeMap = new Map<string, string>()
  if (questionIds.length > 0) {
    const { data: qs } = await admin
      .from('questions')
      .select('id, question_type')
      .in('id', questionIds)
    questionTypeMap = new Map((qs ?? []).map((q) => [q.id, q.question_type ?? 'mcq']))
  }

  // 7a. For MCQ / true_false: look up correct options by option ID
  const mcqOptionIds = answers
    .filter((a) => {
      const qt = questionTypeMap.get(a.question_id) ?? 'mcq'
      return (qt === 'mcq' || qt === 'true_false') && a.selected_option_id !== null
    })
    .map((a) => a.selected_option_id as string)

  let correctOptionSet = new Set<string>()
  if (mcqOptionIds.length > 0) {
    const { data: options, error: optionsError } = await admin
      .from('options')
      .select('id, is_correct')
      .in('id', mcqOptionIds)
    if (optionsError) {
      return NextResponse.json({ error: 'Failed to verify answers' }, { status: 500 })
    }
    correctOptionSet = new Set(
      (options ?? []).filter((o) => o.is_correct).map((o) => o.id)
    )
  }

  // 7b. For fill_blank: fetch accepted answer texts per question
  const fillBlankQIds = questionIds.filter(
    (id) => (questionTypeMap.get(id) ?? 'mcq') === 'fill_blank'
  )
  const correctTextMap = new Map<string, string[]>()
  if (fillBlankQIds.length > 0) {
    const { data: fbOpts } = await admin
      .from('options')
      .select('question_id, text')
      .in('question_id', fillBlankQIds)
      .eq('is_correct', true)
    for (const opt of fbOpts ?? []) {
      const existing = correctTextMap.get(opt.question_id) ?? []
      correctTextMap.set(opt.question_id, [...existing, opt.text.toLowerCase().trim()])
    }
  }

  // 8. Score each answer and bulk-update is_correct
  let totalCorrect = 0
  const updatePromises = answers.map((a) => {
    const qt = questionTypeMap.get(a.question_id) ?? 'mcq'
    let isCorrect = false

    if (qt === 'fill_blank') {
      const typed = (a.typed_answer ?? '').toLowerCase().trim()
      const accepted = correctTextMap.get(a.question_id) ?? []
      isCorrect = typed.length > 0 && accepted.includes(typed)
    } else {
      isCorrect = a.selected_option_id !== null && correctOptionSet.has(a.selected_option_id)
    }

    if (isCorrect) totalCorrect++
    return admin.from('user_answers').update({ is_correct: isCorrect }).eq('id', a.id)
  })
  await Promise.all(updatePromises)

  // 9. Calculate final score
  const totalQuestions = attempt.total_questions ?? answers.length
  const pointsEarned   = totalCorrect * 10

  // 10. Atomically complete the attempt and award points via RPC
  const { error: rpcError } = await admin.rpc('complete_quiz_attempt', {
    p_attempt_id: attemptId,
    p_user_id:    user.id,
    p_score:      totalCorrect,
    p_total:      totalQuestions,
    p_points:     pointsEarned,
  })

  if (rpcError) {
    return NextResponse.json({ error: 'Failed to save results' }, { status: 500 })
  }

  return NextResponse.json({ score: totalCorrect, total: totalQuestions, pointsEarned })
}
