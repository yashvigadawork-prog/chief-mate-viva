-- VOYAGE (Warren's job search). Additive, isolated tables with the voyage_ prefix. Safe to re-run.
CREATE TABLE IF NOT EXISTS voyage_auth (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), pw_hash text, salt text, set_at timestamptz, failed int NOT NULL DEFAULT 0, locked_until timestamptz);
INSERT INTO voyage_auth(id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS voyage_profile (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voyage_prefs (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voyage_pref_history (id serial PRIMARY KEY, changed_at timestamptz NOT NULL DEFAULT now(), before jsonb, after jsonb, summary jsonb);
CREATE TABLE IF NOT EXISTS voyage_cv (id serial PRIMARY KEY, version int NOT NULL, filename text NOT NULL, mime text NOT NULL, bytes int NOT NULL, sha256 text NOT NULL, data bytea NOT NULL, uploaded_at timestamptz NOT NULL DEFAULT now(), is_current boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS voyage_companies (
  id serial PRIMARY KEY, name text NOT NULL, name_key text NOT NULL UNIQUE, website text, hq text, category text,
  fleet jsonb NOT NULL DEFAULT '{}',            -- {types:[], size, avg_age, flags:[], trading_areas:[], pay_min, pay_currency, contract_months, leave_ratio, source}
  ai_tier text, ai_tier_status text, ai_tier_reason text, tier text, tier_by text DEFAULT 'user',   -- tier = Warren's final tier ('1','2','3',NULL)
  research jsonb, researched_at timestamptz, sources jsonb NOT NULL DEFAULT '[]',
  pref_status text NOT NULL DEFAULT 'unknown', pref_detail jsonb NOT NULL DEFAULT '[]', pref_override text,
  status text NOT NULL DEFAULT 'New' CHECK (status IN ('New','Contacted','Follow-up 1','Follow-up 2','Quarterly re-touch','Replied','Interview','Placed','Declined')),
  status_at timestamptz NOT NULL DEFAULT now(), warm boolean NOT NULL DEFAULT false, deprioritised boolean NOT NULL DEFAULT false, stopped boolean NOT NULL DEFAULT false,
  added_by text NOT NULL DEFAULT 'manual', notes text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voyage_candidates (id serial PRIMARY KEY, name text NOT NULL, name_key text NOT NULL UNIQUE, website text, why text, sources jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','added','dismissed')), found_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voyage_contacts (
  id serial PRIMARY KEY, company_id int NOT NULL REFERENCES voyage_companies(id) ON DELETE CASCADE, name text, position text, email text,
  email_status text NOT NULL DEFAULT 'none' CHECK (email_status IN ('verified','reported','unverified','guessed','none')), email_source text,
  linkedin_url text, source text NOT NULL, discovered_at timestamptz NOT NULL DEFAULT now(), notes text);
CREATE UNIQUE INDEX IF NOT EXISTS voyage_contacts_email ON voyage_contacts(company_id, lower(email)) WHERE email IS NOT NULL;
CREATE TABLE IF NOT EXISTS voyage_messages (
  id serial PRIMARY KEY, company_id int NOT NULL REFERENCES voyage_companies(id) ON DELETE CASCADE, contact_id int REFERENCES voyage_contacts(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('email','linkedin','phone','whatsapp','note','interview')), direction text NOT NULL DEFAULT 'out' CHECK (direction IN ('out','in')),
  type text NOT NULL DEFAULT 'initial' CHECK (type IN ('initial','followup1','followup2','retouch','reply','other')),
  to_email text, subject text, draft text, final_body text, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','failed','received','needs_review')),
  created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz, gmail_message_id text, gmail_thread_id text, cv_id int REFERENCES voyage_cv(id), cv_sha256 text, error text);
CREATE INDEX IF NOT EXISTS voyage_messages_thread ON voyage_messages(gmail_thread_id);
CREATE TABLE IF NOT EXISTS voyage_status_history (id serial PRIMARY KEY, company_id int NOT NULL REFERENCES voyage_companies(id) ON DELETE CASCADE, old_status text, new_status text NOT NULL, at timestamptz NOT NULL DEFAULT now(), source text NOT NULL CHECK (source IN ('auto','manual')), notes text);
CREATE TABLE IF NOT EXISTS voyage_gmail (id int PRIMARY KEY DEFAULT 1 CHECK (id=1), email text, refresh_enc text, scopes text, history_id text, connected_at timestamptz, last_sync timestamptz, last_error text);
CREATE TABLE IF NOT EXISTS voyage_usage (provider text, period text, used numeric NOT NULL DEFAULT 0, allowance numeric, remaining numeric, source text NOT NULL DEFAULT 'estimate', reset_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (provider, period));
CREATE TABLE IF NOT EXISTS voyage_usage_log (id serial PRIMARY KEY, provider text NOT NULL, company_id int, action text, credits numeric NOT NULL DEFAULT 1, at timestamptz NOT NULL DEFAULT now(), ok boolean NOT NULL DEFAULT true, note text);
CREATE TABLE IF NOT EXISTS voyage_research_log (id serial PRIMARY KEY, company_id int NOT NULL REFERENCES voyage_companies(id) ON DELETE CASCADE, at timestamptz NOT NULL DEFAULT now(), criteria jsonb, findings jsonb, sources jsonb, tier_reco jsonb, tier_changed_from text);
CREATE TABLE IF NOT EXISTS voyage_log (id serial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL, text text NOT NULL, company_id int REFERENCES voyage_companies(id) ON DELETE SET NULL, ref text);
CREATE TABLE IF NOT EXISTS voyage_milestones (key text PRIMARY KEY, achieved_at timestamptz NOT NULL DEFAULT now(), trigger_ref text);

-- Phone numbers, calls, tasks and personal network (additive only).
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS phone_source text;
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS phone_bad boolean NOT NULL DEFAULT false;
ALTER TABLE voyage_companies ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE voyage_companies ADD COLUMN IF NOT EXISTS phone_source text;
ALTER TABLE voyage_messages ADD COLUMN IF NOT EXISTS outcome text CHECK (outcome IN ('spoke','no_answer','wrong_number'));
CREATE TABLE IF NOT EXISTS voyage_people (
  id serial PRIMARY KEY, name text NOT NULL, relation text NOT NULL DEFAULT 'other' CHECK (relation IN ('shipmate','senior','batchmate','crewing','friend_family','other')),
  works_at text, company_id int REFERENCES voyage_companies(id) ON DELETE SET NULL, phone text, linkedin_url text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','messaged','spoke','lead','intro','no_response')), status_at timestamptz NOT NULL DEFAULT now(),
  offered text, last_contacted timestamptz, notes text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS voyage_tasks (
  id serial PRIMARY KEY, title text NOT NULL, notes text, due date, status text NOT NULL DEFAULT 'todo' CHECK (status IN ('suggested','todo','done','dismissed')),
  kind text NOT NULL DEFAULT 'other', href text, company_id int REFERENCES voyage_companies(id) ON DELETE CASCADE, person_id int REFERENCES voyage_people(id) ON DELETE CASCADE,
  key text UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), done_at timestamptz);

-- What each contact is for and which office it belongs to, with the evidence (additive only).
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'unknown' CHECK (purpose IN ('recruitment','not_recruitment','unknown'));
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS region text NOT NULL DEFAULT 'unknown' CHECK (region IN ('india','outside','unknown'));
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS evidence text;
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS evidence_url text;
ALTER TABLE voyage_contacts ADD COLUMN IF NOT EXISTS confirmed boolean NOT NULL DEFAULT false;
