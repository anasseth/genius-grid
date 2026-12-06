import { z, type ZodError } from 'zod'

const OptionTextSchema = z
  .string()
  .min(1, 'Option text cannot be empty')
  .max(500, 'Option text is too long (max 500 chars)')
  .transform((s) => s.trim())

const QuestionTypeSchema = z
  .enum(['mcq', 'true_false', 'fill_blank'])
  .optional()
  .default('mcq')

export const RawQuestionSchema = z
  .object({
    question: z.string().optional(),
    text: z.string().optional(),
    question_type: QuestionTypeSchema,
    difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
    options: z
      .array(OptionTextSchema)
      .min(2, 'Each question needs at least 2 options')
      .max(6, 'Each question can have at most 6 options')
      .optional(),
    correct_answer: z
      .union([
        z.string().regex(/^[A-Fa-f]$/, 'correct_answer must be a single letter A–F'),
        z.boolean(),
      ])
      .nullable()
      .optional(),
    // fill_blank accepted answer(s)
    answer: z.string().optional(),
    answers: z.array(z.string()).optional(),
    contributor: z.string().max(200).optional(),
    explanation: z.string().max(2000).optional(),
  })
  .superRefine((q, ctx) => {
    const text = q.question ?? q.text ?? ''
    if (text.trim().length < 5) {
      ctx.addIssue({ code: 'custom', message: 'Question text must be at least 5 characters' })
    }

    const type = q.question_type ?? 'mcq'

    if (type === 'fill_blank') {
      const hasAnswer = (q.answer && q.answer.trim().length > 0) || (q.answers && q.answers.length > 0)
      if (!hasAnswer) {
        ctx.addIssue({
          code: 'custom',
          message: 'fill_blank questions need an "answer" string or "answers" array',
        })
      }
      return
    }

    if (type === 'true_false') {
      // Accept a letter (A/B), a boolean, or the words true/false as correct_answer.
      const ca = q.correct_answer
      const ok =
        typeof ca === 'boolean' ||
        (typeof ca === 'string' && /^(a|b|true|false)$/i.test(ca.trim()))
      if (!ok) {
        ctx.addIssue({
          code: 'custom',
          message: 'true_false correct_answer must be A/B, true/false',
        })
      }
      return
    }

    // mcq
    if (!q.options || q.options.length < 2) {
      ctx.addIssue({ code: 'custom', message: 'mcq questions need at least 2 options' })
    }
    if (typeof q.correct_answer !== 'string' || !/^[A-Fa-f]$/.test(q.correct_answer)) {
      ctx.addIssue({
        code: 'custom',
        message: 'mcq correct_answer must be a single letter (A–F)',
      })
    }
  })

export const ExamJsonSchema = z.object({
  exam: z.string().optional(),
  questions: z
    .array(RawQuestionSchema)
    .min(1, 'File must contain at least one question')
    .max(500, 'File contains too many questions (max 500)'),
})

export type ValidatedExam = z.infer<typeof ExamJsonSchema>
export type ValidatedQuestion = z.infer<typeof RawQuestionSchema>

export interface QuestionValidationError {
  index: number
  messages: string[]
}

export function collectValidationErrors(
  result: ReturnType<typeof ExamJsonSchema.safeParse>
): QuestionValidationError[] {
  if (result.success) return []

  const zodError: ZodError = result.error
  const errors: QuestionValidationError[] = []
  const { formErrors } = zodError.flatten()

  // Top-level errors (e.g. empty questions array)
  if (formErrors.length > 0) {
    errors.push({ index: -1, messages: formErrors })
  }

  // Per-question errors come through as questions.X paths
  zodError.issues.forEach((issue) => {
    const path = issue.path as (string | number | symbol)[]
    if (path[0] === 'questions' && typeof path[1] === 'number') {
      const idx = path[1]
      const existing = errors.find((e) => e.index === idx)
      if (existing) {
        existing.messages.push(issue.message)
      } else {
        errors.push({ index: idx, messages: [issue.message] })
      }
    }
  })

  return errors
}
