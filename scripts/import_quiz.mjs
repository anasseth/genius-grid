// Reusable quiz importer — mirrors the admin Import page logic but runs headless
// with the service-role key. Usage:
//   node scripts/import_quiz.mjs <path-to-json> [--category "Agent Factory"] [--time 90]
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

// --- load env from .env.local (no dotenv dependency) ---
const env = {}
for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}

const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing Supabase env vars'); process.exit(1)
}

// --- args ---
const args = process.argv.slice(2)
const filePath = args[0]
if (!filePath) { console.error('Usage: node scripts/import_quiz.mjs <path-to-json> [--category X] [--time N] [--retakes N] [--per-attempt N] [--draft]'); process.exit(1) }
const getFlag = (name, def) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const categoryName = getFlag('--category', 'Agent Factory')
const timePerQuestion = Number(getFlag('--time', '90'))
const difficulty = getFlag('--difficulty', 'Medium')
const maxRetakes = Number(getFlag('--retakes', '0')) // 0 = unlimited
const isDraft = args.includes('--draft') // import unpublished
const perAttempt = Number(getFlag('--per-attempt', '0')) // 0 = every question, otherwise a random draw

// --- parsing (matches ImportClient.parseExamJson) ---
function stripOptionPrefix(opt) {
  return String(opt).replace(/^[A-Za-zΑ-Ωα-ω][.)]\s+|^[A-Za-zΑ-Ωα-ω]\s+/, '').trim()
}
const labels = ['a', 'b', 'c', 'd', 'e', 'f']

function parseQuestion(q) {
  const text = (q.question || q.text || '').trim()
  if (!text) return null
  const questionType = q.question_type || 'mcq'
  const diff = (q.difficulty || '').trim() || null
  const explanation = (q.explanation || '').trim() || null
  const contributor = (q.contributor || '').trim() || null

  let options = []
  if (questionType === 'fill_blank') {
    const accepted = Array.isArray(q.answers) ? q.answers : q.answer ? [q.answer] : []
    options = accepted.map((a) => (a ?? '').trim()).filter(Boolean)
      .map((a) => ({ text: a, label: 'answer', is_correct: true }))
  } else if (questionType === 'true_false') {
    const ca = q.correct_answer
    const trueIsCorrect = ca === true || (typeof ca === 'string' && /^(a|true)$/i.test(ca.trim()))
    options = [
      { text: 'True', label: 'a', is_correct: trueIsCorrect },
      { text: 'False', label: 'b', is_correct: !trueIsCorrect },
    ]
  } else {
    const rawOptions = Array.isArray(q.options) ? q.options : []
    const correctLetter = (q.correct_answer || '').toString().toUpperCase()
    options = rawOptions.slice(0, 6).map((opt, idx) => ({
      text: stripOptionPrefix(opt),
      label: labels[idx] ?? String.fromCharCode(97 + idx),
      is_correct: correctLetter ? 'ABCDEF'.indexOf(correctLetter) === idx : false,
    }))
  }

  return { text, contributed_by: contributor, question_type: questionType, difficulty: diff, explanation, options }
}

async function main() {
  const raw = JSON.parse(readFileSync(filePath, 'utf8'))
  const title = (raw.exam || filePath).trim()
  const description = (raw.description || '').trim()
  const questions = (raw.questions || []).map(parseQuestion).filter(Boolean)

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

  // ensure category
  let categoryId
  const { data: existingCat } = await supabase.from('categories').select('id').ilike('name', categoryName).maybeSingle()
  if (existingCat) categoryId = existingCat.id
  else {
    const { data: newCat, error } = await supabase.from('categories')
      .insert({ name: categoryName, icon: '🤖', color: 'bg-blue-100' }).select().single()
    if (error) { console.error('Category error:', error.message); process.exit(1) }
    categoryId = newCat.id
  }

  const payload = {
    title, description, category_id: categoryId, difficulty,
    time_per_question: timePerQuestion, questions_per_attempt: perAttempt, max_retakes: maxRetakes,
    is_published: !isDraft, questions,
  }

  const { data: quizId, error } = await supabase.rpc('import_quiz_transactional', { p_data: payload })
  if (error) { console.error('Import failed:', error.message); process.exit(1) }

  const types = questions.reduce((a, q) => { a[q.question_type] = (a[q.question_type] || 0) + 1; return a }, {})
  console.log(`✅ Imported "${title}"`)
  console.log(`   quiz_id: ${quizId}`)
  console.log(`   questions: ${questions.length}  types: ${JSON.stringify(types)}  category: ${categoryName}`)
}

main()
