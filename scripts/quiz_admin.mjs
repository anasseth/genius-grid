// Headless quiz admin — list / unpublish / publish / delete quizzes by title.
// Reuses the .env.local service-role pattern from import_quiz.mjs.
//
// Usage:
//   node scripts/quiz_admin.mjs list
//   node scripts/quiz_admin.mjs unpublish "Exact Quiz Title"
//   node scripts/quiz_admin.mjs publish   "Exact Quiz Title"
//   node scripts/quiz_admin.mjs delete    "Exact Quiz Title"
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = {}
for (const line of readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m) env[m[1]] = m[2].trim()
}
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY
if (!SUPABASE_URL || !SERVICE_KEY) { console.error('Missing Supabase env vars'); process.exit(1) }

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

const [cmd, title] = process.argv.slice(2)

async function list() {
  const { data, error } = await supabase
    .from('quizzes')
    .select('id, title, is_published, created_at, questions(count)')
    .order('created_at', { ascending: true })
  if (error) { console.error(error.message); process.exit(1) }
  for (const q of data) {
    const count = q.questions?.[0]?.count ?? 0
    console.log(`${q.is_published ? 'PUB' : 'unp'} | ${String(count).padStart(3)} Qs | ${q.created_at?.slice(0, 10)} | ${q.id} | ${q.title}`)
  }
}

async function findByTitle(t) {
  const { data, error } = await supabase.from('quizzes').select('id, title, is_published').eq('title', t)
  if (error) { console.error(error.message); process.exit(1) }
  if (!data || data.length === 0) { console.error(`No quiz titled exactly: "${t}"`); process.exit(1) }
  return data
}

async function setPublished(t, value) {
  const rows = await findByTitle(t)
  for (const r of rows) {
    const { error } = await supabase.from('quizzes').update({ is_published: value }).eq('id', r.id)
    if (error) { console.error(error.message); process.exit(1) }
    console.log(`${value ? 'Published' : 'Unpublished'}: ${r.id} | ${r.title}`)
  }
}

async function del(t) {
  const rows = await findByTitle(t)
  for (const r of rows) {
    // user_answers.question_id and .selected_option_id are NOT ON DELETE CASCADE, so
    // remove dependents explicitly in order before deleting the quiz itself.
    const { data: qs } = await supabase.from('questions').select('id').eq('quiz_id', r.id)
    const qIds = (qs ?? []).map((q) => q.id)
    if (qIds.length > 0) {
      const { error: uaErr } = await supabase.from('user_answers').delete().in('question_id', qIds)
      if (uaErr) { console.error(`Failed clearing user_answers: ${uaErr.message}`); process.exit(1) }
    }
    const { error: attErr } = await supabase.from('quiz_attempts').delete().eq('quiz_id', r.id)
    if (attErr) { console.error(`Failed clearing quiz_attempts: ${attErr.message}`); process.exit(1) }

    const { error } = await supabase.from('quizzes').delete().eq('id', r.id)
    if (error) { console.error(`Delete failed: ${error.message}`); process.exit(1) }
    console.log(`Deleted: ${r.id} | ${r.title} (cleared ${qIds.length} questions + attempts/answers)`)
  }
}

if (cmd === 'list') await list()
else if (cmd === 'unpublish' && title) await setPublished(title, false)
else if (cmd === 'publish' && title) await setPublished(title, true)
else if (cmd === 'delete' && title) await del(title)
else { console.error('Usage: list | unpublish "<title>" | publish "<title>" | delete "<title>"'); process.exit(1) }
