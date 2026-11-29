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

-- ================= HUMAN-LED MODE (additive) =================
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'ai';
ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_mode_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_mode_check CHECK (mode IN ('ai','human'));
ALTER TABLE sessions ALTER COLUMN profile_key DROP NOT NULL;
ALTER TABLE sessions ALTER COLUMN display_mode DROP NOT NULL;
ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_display_mode_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_display_mode_check CHECK (display_mode IS NULL OR display_mode IN ('minimal','full'));

ALTER TABLE questions ADD COLUMN IF NOT EXISTS version int NOT NULL DEFAULT 1;

-- Reference pack = what a non-expert examiner needs. Only 'approved' packs can be used in a viva.
CREATE TABLE IF NOT EXISTS reference_packs (
  id serial PRIMARY KEY,
  question_id int NOT NULL REFERENCES questions(id),
  pack_version int NOT NULL,
  question_version int NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','rejected')),
  pack jsonb NOT NULL,          -- model_answer, essential_points[{id,text,src}], regulations, technical_details, common_mistakes, follow_ups[{id,text,targets}], marking_guidance, scoring_criteria
  sources jsonb NOT NULL DEFAULT '[]',
  drafted_by text NOT NULL DEFAULT 'ai',
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  UNIQUE (question_id, pack_version)
);

CREATE TABLE IF NOT EXISTS hl_sessions (
  session_id uuid PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  arrangement text NOT NULL CHECK (arrangement IN ('one','two','remote')),
  candidate_name text NOT NULL DEFAULT 'Candidate',
  examiner_name text NOT NULL DEFAULT 'Examiner',
  phase text NOT NULL DEFAULT 'prepare',   -- prepare | consent | ready | asking | answering | between | followup_asking | followup_answering | review | done
  current_ord int NOT NULL DEFAULT 0,
  current_followup int,
  recording text NOT NULL DEFAULT 'off',    -- off | on | paused | stopped
  show_wording boolean NOT NULL DEFAULT false,
  ai_enabled boolean NOT NULL DEFAULT false,
  retention_days int NOT NULL DEFAULT 90,
  audio_deleted_at timestamptz,
  rec_ms int NOT NULL DEFAULT 0
);
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS question_text text;
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS question_version int;
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS pack_id int REFERENCES reference_packs(id);
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS pack_snapshot jsonb;
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '[]';
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS examiner_comment text;

CREATE TABLE IF NOT EXISTS hl_consents (
  session_id uuid REFERENCES sessions(id) ON DELETE CASCADE,
  role text CHECK (role IN ('candidate','examiner')),
  consented_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, role)
);
CREATE TABLE IF NOT EXISTS hl_invites (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  failed_attempts int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','claimed','locked','revoked')),
  claimed_hash text, claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hl_followups (
  id serial PRIMARY KEY,
  session_question_id int NOT NULL REFERENCES session_questions(id) ON DELETE CASCADE,
  ord int NOT NULL,
  text text NOT NULL,
  source text NOT NULL CHECK (source IN ('prepared','checklist','ai','custom'))
);
-- Append-only record of every examiner marker; ms is on the recording clock.
CREATE TABLE IF NOT EXISTS hl_events (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  kind text NOT NULL,
  ms int NOT NULL DEFAULT 0,
  session_question_id int,
  followup_id int,
  meta jsonb NOT NULL DEFAULT '{}',
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hl_segments (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  session_question_id int REFERENCES session_questions(id) ON DELETE CASCADE,
  followup_id int REFERENCES hl_followups(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('question','answer','followup_q','followup_a')),
  start_ms int NOT NULL, end_ms int,
  speaker text NOT NULL, speaker_source text NOT NULL DEFAULT 'auto' CHECK (speaker_source IN ('auto','manual')),
  transcript text, transcript_original text,
  transcript_status text NOT NULL DEFAULT 'none' CHECK (transcript_status IN ('none','machine','edited')),
  reviewed boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS hl_audio (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  segment_id int REFERENCES hl_segments(id) ON DELETE CASCADE,   -- NULL = full recording
  part int NOT NULL DEFAULT 0, seq int NOT NULL DEFAULT 0,
  mime text NOT NULL, data bytea NOT NULL, bytes int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, segment_id, part, seq)
);
CREATE TABLE IF NOT EXISTS hl_corrections (
  id serial PRIMARY KEY, segment_id int NOT NULL REFERENCES hl_segments(id) ON DELETE CASCADE,
  field text NOT NULL, old_value text, new_value text, at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hl_ai (
  id serial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  session_question_id int, category_key text NOT NULL,
  score int, reference_point text, quote text, rationale text,
  decision text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending','accepted','overridden')),
  final_score int, override_reason text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hl_ai_consents (
  id serial PRIMARY KEY, session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  text_hash text NOT NULL, consented_at timestamptz NOT NULL DEFAULT now(), purpose text NOT NULL
);
CREATE TABLE IF NOT EXISTS hl_signals (
  id serial PRIMARY KEY, session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  to_role text NOT NULL, kind text NOT NULL, payload jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
-- per-question and per-session human comments / confirmation flags
ALTER TABLE session_scores ADD COLUMN IF NOT EXISTS human_confirmed boolean NOT NULL DEFAULT true;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS overall_comment text;
ALTER TABLE session_questions DROP CONSTRAINT IF EXISTS session_questions_session_id_ord_key;
ALTER TABLE session_questions DROP CONSTRAINT IF EXISTS session_questions_session_ord_uniq;
ALTER TABLE session_questions ADD CONSTRAINT session_questions_session_ord_uniq UNIQUE (session_id, ord) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE hl_sessions ADD COLUMN IF NOT EXISTS rec_part int NOT NULL DEFAULT 0;

-- Every model call's token use, by task (see AI_RULES.md). Also created on first use by src/lib/ai.ts.
CREATE TABLE IF NOT EXISTS ai_usage (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), task text NOT NULL, model text, key_no int, session_id text,
  input int, cached int, thinking int, output int, total int, ms int, ok boolean NOT NULL DEFAULT true, error text, note text);

-- Human viva fast start: automatic swap of questions whose pack cannot be built (also created on first use by src/lib/hl-plan.ts).
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swap_count int NOT NULL DEFAULT 0;
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS swapped_from jsonb NOT NULL DEFAULT '[]';

-- When the question was handed to the examiner: the server keeps the examiner on a question for at least a couple of minutes (see src/lib/pacing.ts).
ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS asked_at timestamptz;

ALTER TABLE session_questions ADD COLUMN IF NOT EXISTS guide jsonb; -- review-only model answer: {model_answer, essential_points[{text,shown}], references[]}

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS rude_used jsonb NOT NULL DEFAULT '[]'; -- rude lines the examiner was handed, so none repeats in an exam or in the next ones
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS tone_log jsonb NOT NULL DEFAULT '[]'; -- every tone_check call: {at, type, rude, line}, to see whether the examiner calls it
