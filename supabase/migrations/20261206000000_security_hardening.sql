-- ==============================================================
-- Security hardening. Students talk to the database directly with the
-- public key, so every rule here is enforced in Postgres, not the UI.
-- ==============================================================

-- 1. Profiles: students may edit only their name and student ID
--    (previously they could set their own role to 'admin' or change points).
REVOKE UPDATE ON public.profiles FROM anon, authenticated;
GRANT UPDATE (full_name, giaic_id, updated_at) ON public.profiles TO authenticated;

-- 2. Points RPC: only the server (service role) may award points.
REVOKE EXECUTE ON FUNCTION public.complete_quiz_attempt(uuid, uuid, int, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_quiz_attempt(uuid, uuid, int, int, int) TO service_role;

-- 3. Import RPC: run with the caller's rights so RLS ("Admins can manage ...") decides.
ALTER FUNCTION public.import_quiz_transactional(jsonb) SECURITY INVOKER;

-- 4. Analytics RPC: admins only.
CREATE OR REPLACE FUNCTION get_category_success_rates()
RETURNS TABLE(
  category_id     uuid,
  category_name   text,
  category_color  text,
  category_icon   text,
  total_answers   bigint,
  correct_answers bigint,
  success_rate    numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.name,
    c.color,
    c.icon,
    COUNT(ua.id)                                         AS total_answers,
    COUNT(ua.id) FILTER (WHERE ua.is_correct = true)    AS correct_answers,
    ROUND(
      COUNT(ua.id) FILTER (WHERE ua.is_correct = true)::numeric
      / NULLIF(COUNT(ua.id), 0) * 100
    , 1)                                                 AS success_rate
  FROM categories c
  JOIN quizzes    qz ON qz.category_id = c.id
  JOIN questions  q  ON q.quiz_id      = qz.id
  JOIN user_answers ua ON ua.question_id = q.id
  WHERE public.is_admin()
  GROUP BY c.id, c.name, c.color, c.icon
  HAVING COUNT(ua.id) >= 10
  ORDER BY success_rate ASC NULLS LAST;
$$;

-- 5. Answer key: students can't read options.is_correct or questions.explanation.
--    The server reads them with the service role (scoring, results review, admin editor).
REVOKE SELECT ON public.options FROM anon, authenticated;
GRANT SELECT (id, question_id, text, option_label) ON public.options TO anon, authenticated;

REVOKE SELECT ON public.questions FROM anon, authenticated;
GRANT SELECT (id, quiz_id, text, order_index, created_at, contributed_by, difficulty, question_type)
  ON public.questions TO anon, authenticated;

-- Options of fill-in-the-blank questions ARE the answers, and unpublished quizzes stay hidden.
DROP POLICY IF EXISTS "Anyone can view options" ON public.options;
CREATE POLICY "Anyone can view options of published questions"
  ON public.options FOR SELECT USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.questions q
      JOIN public.quizzes z ON z.id = q.quiz_id
      WHERE q.id = options.question_id
        AND z.is_published = true
        AND q.question_type <> 'fill_blank'
    )
  );

-- 6. Attempts: created only through start_quiz_attempt(); never edited by students.
DROP POLICY IF EXISTS "Users can manage own attempts" ON public.quiz_attempts;
CREATE POLICY "Users can view own attempts"
  ON public.quiz_attempts FOR SELECT USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.start_quiz_attempt(p_quiz_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_quiz     quizzes%ROWTYPE;
  v_done     int;
  v_ids      uuid[];
  v_attempt  uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_quiz FROM quizzes WHERE id = p_quiz_id;
  IF NOT FOUND OR (NOT v_quiz.is_published AND NOT is_admin()) THEN
    RAISE EXCEPTION 'quiz_not_found';
  END IF;

  -- Resume an unfinished attempt instead of handing out a fresh question set.
  SELECT id INTO v_attempt FROM quiz_attempts
  WHERE user_id = v_uid AND quiz_id = p_quiz_id AND NOT is_completed
  ORDER BY started_at DESC LIMIT 1;
  IF FOUND THEN RETURN v_attempt; END IF;

  SELECT count(*) INTO v_done FROM quiz_attempts
  WHERE user_id = v_uid AND quiz_id = p_quiz_id AND is_completed;
  IF v_quiz.max_retakes > 0 AND v_done >= v_quiz.max_retakes THEN
    RAISE EXCEPTION 'retake_limit_reached';
  END IF;

  SELECT array_agg(id) INTO v_ids FROM (
    SELECT id FROM questions WHERE quiz_id = p_quiz_id
    ORDER BY random()
    LIMIT NULLIF(v_quiz.questions_per_attempt, 0)
  ) s;
  IF v_ids IS NULL THEN RAISE EXCEPTION 'quiz_has_no_questions'; END IF;

  INSERT INTO quiz_attempts (user_id, quiz_id, question_ids, total_questions)
  VALUES (v_uid, p_quiz_id, v_ids, array_length(v_ids, 1))
  RETURNING id INTO v_attempt;

  RETURN v_attempt;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_quiz_attempt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_quiz_attempt(uuid) TO authenticated;

-- 7. Answers: one per question, only for questions in your own open attempt.
--    Removes duplicate rows first (they inflated scores); keeps the first one saved.
DELETE FROM public.user_answers a
USING public.user_answers b
WHERE a.attempt_id = b.attempt_id
  AND a.question_id = b.question_id
  AND a.ctid > b.ctid;

ALTER TABLE public.user_answers
  ADD CONSTRAINT user_answers_one_per_question UNIQUE (attempt_id, question_id);

DROP POLICY IF EXISTS "Users can manage own answers" ON public.user_answers;
CREATE POLICY "Users can view own answers"
  ON public.user_answers FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.quiz_attempts a WHERE a.id = attempt_id AND a.user_id = auth.uid())
  );
CREATE POLICY "Users can answer in own open attempt"
  ON public.user_answers FOR INSERT WITH CHECK (
    is_correct = false AND EXISTS (
      SELECT 1 FROM public.quiz_attempts a
      WHERE a.id = attempt_id
        AND a.user_id = auth.uid()
        AND NOT a.is_completed
        AND question_id = ANY (a.question_ids)
    )
  );
