-- ==============================================================
-- 1. Fix RLS recursion: create is_admin() security-definer fn
--    This function runs WITHOUT RLS so it cannot recurse.
-- ==============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Drop old policies that had recursive profiles sub-selects
DROP POLICY IF EXISTS "Admins can view all profiles"             ON public.profiles;
DROP POLICY IF EXISTS "Admins can manage categories"            ON public.categories;
DROP POLICY IF EXISTS "Admins can manage quizzes"               ON public.quizzes;
DROP POLICY IF EXISTS "Anyone can view questions of visible quizzes" ON public.questions;
DROP POLICY IF EXISTS "Admins can manage questions"             ON public.questions;
DROP POLICY IF EXISTS "Admins can manage options"               ON public.options;
DROP POLICY IF EXISTS "Admins can view all attempts"            ON public.quiz_attempts;

-- Replacement policies using is_admin() (no recursion)
CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT USING (is_admin());

CREATE POLICY "Admins can manage categories"
  ON public.categories FOR ALL USING (is_admin());

CREATE POLICY "Admins can manage quizzes"
  ON public.quizzes FOR ALL USING (is_admin());

CREATE POLICY "Anyone can view questions of visible quizzes"
  ON public.questions FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.quizzes
      WHERE id = quiz_id AND (is_published = true OR is_admin())
    )
  );

CREATE POLICY "Admins can manage questions"
  ON public.questions FOR ALL USING (is_admin());

CREATE POLICY "Admins can manage options"
  ON public.options FOR ALL USING (is_admin());

CREATE POLICY "Admins can view all attempts"
  ON public.quiz_attempts FOR SELECT USING (is_admin());

-- ==============================================================
-- 2. Per-question difficulty (overrides quiz-level difficulty)
-- ==============================================================
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS difficulty text DEFAULT NULL;

-- ==============================================================
-- 3. Question type: mcq | true_false | fill_blank | match_column
-- ==============================================================
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS question_type text NOT NULL DEFAULT 'mcq';

-- ==============================================================
-- 4. Typed answer column for fill-in-blank responses
-- ==============================================================
ALTER TABLE public.user_answers
  ADD COLUMN IF NOT EXISTS typed_answer text DEFAULT NULL;
