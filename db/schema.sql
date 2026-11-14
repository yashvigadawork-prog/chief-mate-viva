-- Chief Mate F2 viva app. Safe to re-run (everything is IF NOT EXISTS).
-- No pass/fail anywhere on purpose (deferred by the user).

CREATE TABLE IF NOT EXISTS topics (
  code text PRIMARY KEY,                -- syllabus numbering, e.g. 14.2.3
  title text NOT NULL,
  parent_code text REFERENCES topics(code),
  sort int NOT NULL,
  is_leaf boolean NOT NULL DEFAULT false -- leaf = asked and tracked
);

CREATE TABLE IF NOT EXISTS questions (
  id serial PRIMARY KEY,
  topic_code text REFERENCES topics(code),   -- NULL = not yet tagged (shown as a gap)
  text text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('supplied','derived','syllabus','ai')),
  -- supplied = verbatim from captains/surveyors; syllabus = built from a syllabus bullet;
  -- derived = built from a supplied example; ai = AI generated practice question
  source_ref text NOT NULL,                  -- e.g. "F2 Chief Mate Oral Ques, p3, 23 Jul 24"
  tag_method text,                           -- syllabus | keyword | manual | ai
  expected_points jsonb NOT NULL DEFAULT '[]',
  regulations jsonb NOT NULL DEFAULT '[]',
  common_mistakes jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true,
  UNIQUE (kind, text, source_ref)
);
CREATE INDEX IF NOT EXISTS questions_topic ON questions(topic_code);

CREATE TABLE IF NOT EXISTS material_chunks (
  id serial PRIMARY KEY,
  doc text NOT NULL,
  page_from int NOT NULL,
  page_to int NOT NULL,
  content text NOT NULL,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  UNIQUE (doc, page_from)
);
CREATE INDEX IF NOT EXISTS material_tsv ON material_chunks USING gin(tsv);

CREATE TABLE IF NOT EXISTS examiner_profiles (
  key text PRIMARY KEY,
  name text NOT NULL,
  tactics text NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS rubric_categories (
  key text PRIMARY KEY,
  tier int NOT NULL CHECK (tier IN (1,2)),
  name text NOT NULL,
  descriptor text NOT NULL,
  sort int NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS rubric_bands (
  score int PRIMARY KEY CHECK (score BETWEEN 1 AND 5),
  label text NOT NULL,
  description text NOT NULL
);

-- Optional anchor example answers. Left empty until the user supplies real ones.
CREATE TABLE IF NOT EXISTS rubric_anchors (
  category_key text REFERENCES rubric_categories(key),
  score int REFERENCES rubric_bands(score),
  anchor_text text NOT NULL,
  PRIMARY KEY (category_key, score)
);

CREATE TABLE IF NOT EXISTS app_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','abandoned')),
  duration_min int NOT NULL CHECK (duration_min IN (25,45)),
  main_q_target int NOT NULL,
  new_ratio int NOT NULL CHECK (new_ratio BETWEEN 0 AND 100),
  display_mode text NOT NULL CHECK (display_mode IN ('minimal','full')),
  profile_key text NOT NULL REFERENCES examiner_profiles(key), -- never sent to the browser
  nudge_limit int NOT NULL DEFAULT 1,
  nudge_used int NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  scored_at timestamptz,
  completed_seq int,           -- 1,2,3... among completed sessions (drives the 10-session decay)
  summary jsonb,
  is_test boolean NOT NULL DEFAULT false -- test data stays separate from real records
);

CREATE TABLE IF NOT EXISTS session_questions (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  ord int NOT NULL,
  question_id int NOT NULL REFERENCES questions(id),
  topic_code text REFERENCES topics(code),
  is_repeat boolean NOT NULL,
  times_asked_before int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','asked','skipped')),
  tech_mean numeric(3,2),
  qualifies boolean,
  basis text CHECK (basis IN ('material','web','mixed','insufficient')),
  UNIQUE (session_id, ord)
);

CREATE TABLE IF NOT EXISTS turns (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  session_question_id int REFERENCES session_questions(id),
  client_seq int NOT NULL,                  -- makes retries safe (no duplicates)
  role text NOT NULL CHECK (role IN ('examiner','candidate')),
  text text NOT NULL,
  kind text,                                -- main | followup | nudge | answer
  ts timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, client_seq)
);

CREATE TABLE IF NOT EXISTS question_scores (
  session_question_id int REFERENCES session_questions(id) ON DELETE CASCADE,
  category_key text REFERENCES rubric_categories(key),
  score int CHECK (score BETWEEN 1 AND 5),
  explanation text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY (session_question_id, category_key)
);

CREATE TABLE IF NOT EXISTS session_scores (
  session_id uuid REFERENCES sessions(id) ON DELETE CASCADE,
  category_key text REFERENCES rubric_categories(key),
  score int CHECK (score BETWEEN 1 AND 5),
  explanation text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY (session_id, category_key)
);

CREATE TABLE IF NOT EXISTS topic_mastery (
  topic_code text PRIMARY KEY REFERENCES topics(code),
  status text NOT NULL DEFAULT 'Not yet tested'
    CHECK (status IN ('Weak','Improving','Strong','Not yet tested')),
  streak int NOT NULL DEFAULT 0,
  ever_two_streak boolean NOT NULL DEFAULT false,
  times_asked int NOT NULL DEFAULT 0,
  last_seq int                               -- completed_seq of the last session that asked it
);

CREATE TABLE IF NOT EXISTS topic_events (
  id serial PRIMARY KEY,
  topic_code text NOT NULL REFERENCES topics(code),
  session_id uuid REFERENCES sessions(id) ON DELETE CASCADE,
  session_question_id int,
  event text NOT NULL CHECK (event IN ('score','status_change','decay')),
  score numeric(3,2),
  old_status text,
  new_status text,
  streak_after int,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS search_log (
  id serial PRIMARY KEY,
  session_id uuid REFERENCES sessions(id) ON DELETE CASCADE,
  session_question_id int,
  ts timestamptz NOT NULL DEFAULT now(),
  query text NOT NULL,
  reason text,
  affected_assessment boolean
);

ALTER TABLE topics ADD COLUMN IF NOT EXISTS items jsonb NOT NULL DEFAULT '{}';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS material jsonb NOT NULL DEFAULT '[]';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS material_quality text;
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS sources jsonb NOT NULL DEFAULT '[]';
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'live';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS gaps jsonb NOT NULL DEFAULT '[]';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS safety_errors jsonb NOT NULL DEFAULT '[]';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS mastery_change jsonb;
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE search_log ADD COLUMN IF NOT EXISTS result text;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS notes jsonb NOT NULL DEFAULT '[]';
