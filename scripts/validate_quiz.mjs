// Mechanical QA gate for a rebuilt quiz JSON. Catches the two leaks the old quizzes
// had (answer always at one position, correct option always the longest) plus basic
// structural problems. Exits non-zero on any hard failure.
//
// Usage: node scripts/validate_quiz.mjs "../Quiz_Content/06_Skills_And_Connectors.json"
import { readFileSync } from 'node:fs'

const filePath = process.argv[2]
if (!filePath) { console.error('Usage: node scripts/validate_quiz.mjs <path-to-json>'); process.exit(1) }

const raw = JSON.parse(readFileSync(filePath, 'utf8'))
const questions = raw.questions ?? []
const errors = []
const warnings = []

const LETTER_MAX = 0.40     // no single MCQ answer letter may exceed this share
const LENGTH_LEAK_MAX = 0.30 // share of MCQs where the correct option is the longest

function stripPrefix(s) {
  return String(s).replace(/^[A-Za-z][.)]\s+/, '').trim()
}

let mcqCount = 0
const letterCounts = {}
let longestCorrectCount = 0
const tfCounts = { true: 0, false: 0 }

questions.forEach((q, i) => {
  const n = i + 1
  const type = q.question_type || 'mcq'
  if (!q.question || !String(q.question).trim()) errors.push(`Q${n}: empty question text`)
  if (!q.explanation || !String(q.explanation).trim()) errors.push(`Q${n}: missing explanation`)

  if (type === 'mcq') {
    mcqCount++
    const opts = Array.isArray(q.options) ? q.options : []
    if (opts.length < 3) errors.push(`Q${n}: MCQ needs >=3 options (has ${opts.length})`)
    const letter = String(q.correct_answer || '').toUpperCase()
    if (!/^[A-F]$/.test(letter)) { errors.push(`Q${n}: invalid correct_answer "${q.correct_answer}"`); return }
    const idx = 'ABCDEF'.indexOf(letter)
    if (idx >= opts.length) { errors.push(`Q${n}: correct_answer ${letter} out of range`); return }
    letterCounts[letter] = (letterCounts[letter] || 0) + 1

    const lens = opts.map((o) => stripPrefix(o).length)
    const maxLen = Math.max(...lens)
    if (lens[idx] === maxLen && lens.filter((l) => l === maxLen).length === 1) longestCorrectCount++
    // soft nudge: correct option much longer than the mean distractor
    const others = lens.filter((_, k) => k !== idx)
    const avgOther = others.reduce((a, b) => a + b, 0) / (others.length || 1)
    if (lens[idx] > avgOther * 1.6) warnings.push(`Q${n}: correct option notably longer than distractors`)
  } else if (type === 'true_false') {
    const v = String(q.correct_answer).toLowerCase()
    const truthy = v === 'true' || v === 'a'
    tfCounts[truthy ? 'true' : 'false']++
  } else if (type === 'fill_blank') {
    const answers = Array.isArray(q.answers) ? q.answers : q.answer ? [q.answer] : []
    if (answers.length === 0) errors.push(`Q${n}: fill_blank has no answers`)
  }
})

// distribution checks
for (const [letter, c] of Object.entries(letterCounts)) {
  if (mcqCount > 0 && c / mcqCount > LETTER_MAX) {
    errors.push(`Answer "${letter}" is correct in ${c}/${mcqCount} MCQs (${Math.round((c / mcqCount) * 100)}%) — exceeds ${LETTER_MAX * 100}% cap`)
  }
}
if (mcqCount > 0 && longestCorrectCount / mcqCount > LENGTH_LEAK_MAX) {
  errors.push(`Correct option is the single longest in ${longestCorrectCount}/${mcqCount} MCQs (${Math.round((longestCorrectCount / mcqCount) * 100)}%) — length leak, exceeds ${LENGTH_LEAK_MAX * 100}%`)
}
const tfTotal = tfCounts.true + tfCounts.false
if (tfTotal >= 4 && (tfCounts.true === 0 || tfCounts.false === 0)) {
  warnings.push(`True/False answers are all "${tfCounts.true ? 'true' : 'false'}" — mix them`)
}

// report
const total = questions.length
const dist = Object.entries(letterCounts).sort().map(([l, c]) => `${l}:${c}`).join(' ')
console.log(`File: ${filePath}`)
console.log(`Questions: ${total}  (MCQ ${mcqCount}, T/F ${tfTotal}, fill ${total - mcqCount - tfTotal})`)
console.log(`MCQ answer distribution: ${dist || '(none)'}`)
console.log(`T/F: true ${tfCounts.true} / false ${tfCounts.false}`)
console.log(`Longest-is-correct: ${longestCorrectCount}/${mcqCount}`)
warnings.forEach((w) => console.log(`  WARN  ${w}`))
if (errors.length) {
  console.log(`\nFAIL (${errors.length}):`)
  errors.forEach((e) => console.log(`  ERROR ${e}`))
  process.exit(1)
}
console.log('\nPASS')
