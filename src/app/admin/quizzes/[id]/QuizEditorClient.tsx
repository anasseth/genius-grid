'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ChevronLeft, Plus, Trash2, Save, CheckCircle,
  ChevronDown, ChevronRight as ChevronRightIcon,
} from 'lucide-react'
import type { Category, Quiz, QuestionType } from '@/lib/types'
import { createClient } from '@/lib/supabase/client'

// ─── Local types ────────────────────────────────────────────────────────────

type Difficulty = '' | 'Easy' | 'Medium' | 'Hard'

interface LocalOption {
  id?: string
  text: string
  is_correct: boolean
  option_label: string
}

interface LocalQuestion {
  id?: string
  text: string
  contributed_by: string
  order_index: number
  difficulty: Difficulty
  question_type: QuestionType
  options: LocalOption[]
  fill_blank_answer: string
}

interface Props {
  quiz: Quiz | null
  categories: Category[]
  isNew: boolean
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const defaultMcqOptions = (): LocalOption[] => [
  { text: '', is_correct: true,  option_label: 'a' },
  { text: '', is_correct: false, option_label: 'b' },
  { text: '', is_correct: false, option_label: 'c' },
  { text: '', is_correct: false, option_label: 'd' },
]

const defaultTrueFalseOptions = (): LocalOption[] => [
  { text: 'True',  is_correct: true,  option_label: 'a' },
  { text: 'False', is_correct: false, option_label: 'b' },
]

const defaultQuestion = (order: number): LocalQuestion => ({
  text: '',
  contributed_by: '',
  order_index: order,
  difficulty: '',
  question_type: 'mcq',
  options: defaultMcqOptions(),
  fill_blank_answer: '',
})

function parseQuestion(q: any): LocalQuestion {
  const qt: QuestionType = q.question_type ?? 'mcq'
  const opts: LocalOption[] = (q.options ?? [])
    .sort((a: any, b: any) => a.option_label.localeCompare(b.option_label))
    .map((o: any) => ({
      id: o.id,
      text: o.text,
      is_correct: o.is_correct,
      option_label: o.option_label,
    }))

  if (qt === 'fill_blank') {
    const answerOpt = opts.find(o => o.option_label === 'answer')
    return {
      id: q.id,
      text: q.text,
      contributed_by: q.contributed_by ?? '',
      order_index: q.order_index,
      difficulty: (q.difficulty as Difficulty) ?? '',
      question_type: 'fill_blank',
      options: answerOpt ? [answerOpt] : [],
      fill_blank_answer: answerOpt?.text ?? '',
    }
  }

  return {
    id: q.id,
    text: q.text,
    contributed_by: q.contributed_by ?? '',
    order_index: q.order_index,
    difficulty: (q.difficulty as Difficulty) ?? '',
    question_type: qt,
    options: opts,
    fill_blank_answer: '',
  }
}

function getOptionsForSave(q: LocalQuestion): LocalOption[] {
  if (q.question_type === 'fill_blank') {
    const answer = q.fill_blank_answer.trim()
    if (!answer) return []
    return [{
      id: q.options[0]?.id,
      text: answer,
      is_correct: true,
      option_label: 'answer',
    }]
  }
  return q.options
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq:          'MCQ',
  true_false:   'True / False',
  fill_blank:   'Fill in the Blank',
  match_column: 'Match the Column',
}

const DIFFICULTY_STYLES: Record<string, string> = {
  Easy:   'text-green-600 bg-green-50',
  Medium: 'text-orange-500 bg-orange-50',
  Hard:   'text-red-600 bg-red-50',
}

const TYPE_STYLES: Record<QuestionType, string> = {
  mcq:          'text-primary bg-violet-50',
  true_false:   'text-blue-600 bg-blue-50',
  fill_blank:   'text-teal-600 bg-teal-50',
  match_column: 'text-purple-600 bg-purple-50',
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function QuizEditorClient({ quiz, categories, isNew }: Props) {
  const router = useRouter()
  const supabase = createClient()

  const [title, setTitle]           = useState(quiz?.title ?? '')
  const [description, setDescription] = useState(quiz?.description ?? '')
  const [categoryId, setCategoryId] = useState(quiz?.category_id ?? '')
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>(quiz?.difficulty ?? 'Medium')
  const [timePerQuestion, setTimePerQuestion] = useState(quiz?.time_per_question ?? 30)
  const [questionsPerAttempt, setQuestionsPerAttempt] = useState(quiz?.questions_per_attempt ?? 0)
  const [maxRetakes, setMaxRetakes] = useState(quiz?.max_retakes ?? 0)
  const [isPublished, setIsPublished] = useState(quiz?.is_published ?? false)

  const [questions, setQuestions] = useState<LocalQuestion[]>(
    (quiz?.questions ?? []).map(parseQuestion)
  )
  const [expandedSet, setExpandedSet] = useState<Set<number>>(
    isNew ? new Set([0]) : new Set()
  )

  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(false)
  const [error, setError]     = useState<string | null>(null)

  // ── Expand / collapse ─────────────────────────────────────────────────────

  const toggleExpand = (idx: number) =>
    setExpandedSet(prev => {
      const next = new Set<number>(Array.from(prev))
      next.has(idx) ? next.delete(idx) : next.add(idx)
      return next
    })

  const expandAll   = () => setExpandedSet(new Set<number>(questions.map((_, i) => i)))
  const collapseAll = () => setExpandedSet(new Set<number>())

  // ── Question mutations ────────────────────────────────────────────────────

  const addQuestion = () => {
    const newIdx = questions.length
    setQuestions(prev => [...prev, defaultQuestion(newIdx)])
    setExpandedSet(prev => new Set<number>([...Array.from(prev), newIdx]))
  }

  const removeQuestion = (index: number) => {
    setQuestions(prev => prev.filter((_, i) => i !== index))
    setExpandedSet(prev => {
      const next = new Set<number>()
      Array.from(prev).forEach(idx => {
        if (idx < index) next.add(idx)
        else if (idx > index) next.add(idx - 1)
      })
      return next
    })
  }

  const updateQuestion = (index: number, field: keyof LocalQuestion, value: any) =>
    setQuestions(prev => prev.map((q, i) => i === index ? { ...q, [field]: value } : q))

  const changeQuestionType = (index: number, newType: QuestionType) => {
    setQuestions(prev => prev.map((q, i) => {
      if (i !== index) return q
      if (newType === 'true_false') return { ...q, question_type: newType, options: defaultTrueFalseOptions(), fill_blank_answer: '' }
      if (newType === 'fill_blank') return { ...q, question_type: newType, options: [], fill_blank_answer: '' }
      if (newType === 'mcq')        return { ...q, question_type: newType, options: defaultMcqOptions(), fill_blank_answer: '' }
      return { ...q, question_type: newType, options: [], fill_blank_answer: '' }
    }))
  }

  const updateOption = (qIdx: number, oIdx: number, text: string) =>
    setQuestions(prev => prev.map((q, i) =>
      i === qIdx
        ? { ...q, options: q.options.map((o, j) => j === oIdx ? { ...o, text } : o) }
        : q
    ))

  const setCorrectOption = (qIdx: number, oIdx: number) =>
    setQuestions(prev => prev.map((q, i) =>
      i === qIdx
        ? { ...q, options: q.options.map((o, j) => ({ ...o, is_correct: j === oIdx })) }
        : q
    ))

  // ── Save ──────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!title.trim()) { setError('Quiz title is required.'); return }
    setSaving(true)
    setError(null)

    let quizId = quiz?.id

    if (isNew) {
      const { data, error: createError } = await supabase
        .from('quizzes')
        .insert({ title, description: description || null, category_id: categoryId || null, difficulty, time_per_question: timePerQuestion, questions_per_attempt: questionsPerAttempt, max_retakes: maxRetakes, is_published: isPublished })
        .select().single()
      if (createError || !data) { setError(createError?.message ?? 'Failed to create quiz.'); setSaving(false); return }
      quizId = data.id
    } else {
      const { error: updateError } = await supabase
        .from('quizzes')
        .update({ title, description: description || null, category_id: categoryId || null, difficulty, time_per_question: timePerQuestion, questions_per_attempt: questionsPerAttempt, max_retakes: maxRetakes, is_published: isPublished, updated_at: new Date().toISOString() })
        .eq('id', quizId!)
      if (updateError) { setError(updateError.message); setSaving(false); return }
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]
      let questionId = q.id

      if (!q.id) {
        const { data: qData, error: qErr } = await supabase
          .from('questions')
          .insert({ quiz_id: quizId!, text: q.text, contributed_by: q.contributed_by.trim() || null, order_index: i, difficulty: q.difficulty || null, question_type: q.question_type })
          .select('id').single()
        if (qErr || !qData) continue
        questionId = qData.id
      } else {
        await supabase.from('questions')
          .update({ text: q.text, contributed_by: q.contributed_by.trim() || null, order_index: i, difficulty: q.difficulty || null, question_type: q.question_type })
          .eq('id', q.id)
      }

      const optsToSave = getOptionsForSave(q)
      for (const opt of optsToSave) {
        if (opt.id) {
          await supabase.from('options')
            .update({ text: opt.text, is_correct: opt.is_correct })
            .eq('id', opt.id)
        } else {
          await supabase.from('options')
            .insert({ question_id: questionId!, text: opt.text, is_correct: opt.is_correct, option_label: opt.option_label })
        }
      }
    }

    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
    if (isNew) router.push(`/admin/quizzes/${quizId}`)
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div>
      {/* ── Sticky header ───────────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-white border-b border-gray-100 shadow-sm px-8 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => router.push('/admin/quizzes')}
              className="p-2 rounded-xl hover:bg-gray-100 transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-slate-600" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-slate-800">
                {isNew ? 'Create Quiz' : 'Edit Quiz'}
              </h1>
              {!isNew && (
                <p className="text-slate-400 text-xs mt-0.5">
                  {questions.length} questions
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center space-x-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold text-sm hover:bg-primaryHover transition-colors shadow-soft disabled:opacity-60"
          >
            {saved ? (
              <><CheckCircle className="w-4 h-4" /><span>Saved!</span></>
            ) : (
              <><Save className="w-4 h-4" /><span>{saving ? 'Saving…' : 'Save Quiz'}</span></>
            )}
          </button>
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────────── */}
      <div className="p-8 max-w-4xl mx-auto">
        {error && (
          <div className="bg-red-50 text-red-600 text-sm font-medium px-4 py-3 rounded-xl border border-red-100 mb-6">
            {error}
          </div>
        )}

        {/* Quiz Details */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-6">
          <h2 className="text-lg font-bold text-slate-800 mb-5">Quiz Details</h2>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Title *</label>
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none"
                placeholder="e.g. Algebra Basics" />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Description</label>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none resize-none"
                placeholder="Optional description…" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Category</label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none bg-white">
                  <option value="">No category</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Quiz Difficulty</label>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as any)}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none bg-white">
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Time per question (seconds)</label>
                <input type="number" min={5} max={300} value={timePerQuestion}
                  onChange={(e) => setTimePerQuestion(Number(e.target.value))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Status</label>
                <button type="button" onClick={() => setIsPublished((p) => !p)}
                  className={`w-full px-4 py-3 rounded-xl font-semibold text-sm border-2 transition-colors ${isPublished ? 'bg-green-50 border-green-200 text-green-700' : 'bg-orange-50 border-orange-200 text-orange-600'}`}>
                  {isPublished ? '✓ Published' : '○ Draft'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Questions per attempt</label>
                <p className="text-xs text-slate-400 mb-2">Shuffled from full pool. 0 = use all.</p>
                <input type="number" min={0} value={questionsPerAttempt}
                  onChange={(e) => setQuestionsPerAttempt(Number(e.target.value))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none"
                  placeholder="0 = all" />
                {questionsPerAttempt > 0 && questions.length > 0 && (
                  <p className="text-xs text-primary mt-1.5 font-medium">
                    {Math.min(questionsPerAttempt, questions.length)} of {questions.length} shown
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Max retakes</label>
                <p className="text-xs text-slate-400 mb-2">Per student. 0 = unlimited.</p>
                <input type="number" min={0} value={maxRetakes}
                  onChange={(e) => setMaxRetakes(Number(e.target.value))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none"
                  placeholder="0 = unlimited" />
                {maxRetakes > 0 && (
                  <p className="text-xs text-orange-500 mt-1.5 font-medium">
                    Students can retake {maxRetakes}×
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Questions section */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-slate-800">
              Questions ({questions.length})
            </h2>
            {questions.length > 0 && (
              <div className="flex items-center space-x-3">
                <button onClick={collapseAll}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 transition-colors">
                  Collapse all
                </button>
                <button onClick={expandAll}
                  className="text-xs font-semibold text-primary hover:text-primaryHover transition-colors">
                  Expand all
                </button>
              </div>
            )}
          </div>

          {questions.length === 0 && (
            <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-8 text-center">
              <p className="text-slate-400 font-medium">No questions yet.</p>
              <p className="text-slate-300 text-sm mt-1">Add your first question below.</p>
            </div>
          )}

          <div className="space-y-2">
            {questions.map((q, qIdx) => {
              const isExpanded = expandedSet.has(qIdx)
              return (
                <div key={qIdx} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  {/* Collapsed row */}
                  <div
                    onClick={() => toggleExpand(qIdx)}
                    className="flex items-center px-5 py-3.5 cursor-pointer hover:bg-gray-50 transition-colors select-none"
                  >
                    <span className="text-xs font-bold text-primary bg-violet-50 px-2.5 py-1 rounded-full mr-3 flex-shrink-0">
                      Q{qIdx + 1}
                    </span>

                    <p className="flex-1 text-sm font-medium text-slate-700 truncate min-w-0 mr-3">
                      {q.text.trim() || <span className="text-slate-300 italic">Empty question</span>}
                    </p>

                    <div className="flex items-center space-x-1.5 flex-shrink-0 mr-3">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${TYPE_STYLES[q.question_type]}`}>
                        {QUESTION_TYPE_LABELS[q.question_type]}
                      </span>
                      {q.difficulty && (
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${DIFFICULTY_STYLES[q.difficulty]}`}>
                          {q.difficulty}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={(e) => { e.stopPropagation(); removeQuestion(qIdx) }}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-slate-300 hover:text-red-500 transition-colors mr-2 flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    {isExpanded
                      ? <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      : <ChevronRightIcon className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    }
                  </div>

                  {/* Expanded editor */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 px-5 pb-5 pt-4 space-y-4">
                      {/* Question text */}
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-2">Question Text</label>
                        <textarea
                          value={q.text}
                          onChange={(e) => updateQuestion(qIdx, 'text', e.target.value)}
                          rows={2}
                          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none resize-none"
                          placeholder="Enter question…"
                        />
                      </div>

                      {/* Meta row: contributed by + difficulty + type */}
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Contributed by <span className="font-normal text-slate-400">(optional)</span>
                          </label>
                          <input
                            type="text"
                            value={q.contributed_by}
                            onChange={(e) => updateQuestion(qIdx, 'contributed_by', e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-primary focus:outline-none"
                            placeholder="Author name"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">Question Difficulty</label>
                          <select
                            value={q.difficulty}
                            onChange={(e) => updateQuestion(qIdx, 'difficulty', e.target.value as Difficulty)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-primary focus:outline-none bg-white"
                          >
                            <option value="">— Same as quiz —</option>
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">Question Type</label>
                          <select
                            value={q.question_type}
                            onChange={(e) => changeQuestionType(qIdx, e.target.value as QuestionType)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-primary focus:outline-none bg-white"
                          >
                            <option value="mcq">Multiple Choice (MCQ)</option>
                            <option value="true_false">True / False</option>
                            <option value="fill_blank">Fill in the Blank</option>
                            <option value="match_column">Match the Column</option>
                          </select>
                        </div>
                      </div>

                      {/* Type-specific answer editor */}
                      {q.question_type === 'mcq' && (
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Options <span className="font-normal text-slate-400">(click letter to mark correct)</span>
                          </label>
                          <div className="space-y-2">
                            {q.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center space-x-3">
                                <button
                                  onClick={() => setCorrectOption(qIdx, oIdx)}
                                  className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-sm font-bold border-2 transition-all ${opt.is_correct ? 'bg-primary border-primary text-white' : 'border-gray-200 text-slate-400 hover:border-primary/50'}`}
                                >
                                  {opt.option_label.toUpperCase()}
                                </button>
                                <input
                                  type="text"
                                  value={opt.text}
                                  onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                                  className={`flex-1 px-4 py-2.5 border rounded-xl text-slate-800 text-sm focus:ring-2 focus:ring-primary focus:outline-none transition-colors ${opt.is_correct ? 'border-primary bg-violet-50' : 'border-gray-200'}`}
                                  placeholder={`Option ${opt.option_label.toUpperCase()}`}
                                />
                                {opt.is_correct && (
                                  <span className="text-xs font-bold text-green-600 bg-green-50 px-2 py-1 rounded-lg whitespace-nowrap">
                                    Correct
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {q.question_type === 'true_false' && (
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Correct Answer
                          </label>
                          <div className="flex space-x-3">
                            {q.options.map((opt, oIdx) => (
                              <button
                                key={oIdx}
                                onClick={() => setCorrectOption(qIdx, oIdx)}
                                className={`flex-1 py-3 rounded-xl font-bold text-sm border-2 transition-all ${opt.is_correct ? 'bg-primary border-primary text-white' : 'border-gray-200 text-slate-500 hover:border-primary/30'}`}
                              >
                                {opt.text}
                                {opt.is_correct && ' ✓'}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {q.question_type === 'fill_blank' && (
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-2">
                            Correct Answer
                            <span className="font-normal text-slate-400 ml-1">(student must type this exactly, case-insensitive)</span>
                          </label>
                          <input
                            type="text"
                            value={q.fill_blank_answer}
                            onChange={(e) => updateQuestion(qIdx, 'fill_blank_answer', e.target.value)}
                            className="w-full px-4 py-3 border border-primary/40 bg-teal-50 rounded-xl text-slate-800 focus:ring-2 focus:ring-primary focus:outline-none"
                            placeholder="Type the correct answer…"
                          />
                        </div>
                      )}

                      {q.question_type === 'match_column' && (
                        <div className="bg-purple-50 border border-purple-100 rounded-xl p-4 text-sm text-purple-700">
                          <p className="font-semibold mb-1">Match the Column — coming soon</p>
                          <p className="text-purple-500">
                            Full match-column pair editing is under development. Save the question type now and pairs will be editable in an upcoming update.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Add Question */}
        <button
          onClick={addQuestion}
          className="w-full py-4 border-2 border-dashed border-primary/30 rounded-2xl text-primary font-bold text-sm hover:border-primary hover:bg-violet-50 transition-all flex items-center justify-center space-x-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add Question</span>
        </button>
      </div>
    </div>
  )
}
