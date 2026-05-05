-- ═══════════════════════════════════════════════════════════════════════
-- EXAMSPRO — PRODUCTION DATABASE SCHEMA v2.0
-- Supports 1000+ concurrent exam takers
-- Run this ENTIRE file in Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─────────────────────────────────────────────
-- DROP OLD PERMISSIVE POLICIES (safe re-run)
-- ─────────────────────────────────────────────
DO $$ DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies
    WHERE policyname LIKE 'allow_all_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- ─────────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('teacher','student')),
  access_code   TEXT,
  class         TEXT,
  subject       TEXT,
  profile_pic   TEXT,
  approved      BOOLEAN DEFAULT FALSE,
  is_active     BOOLEAN DEFAULT TRUE,
  last_seen     TIMESTAMPTZ,
  metadata      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS access_codes (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  code        TEXT UNIQUE NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('teacher','student')),
  used        BOOLEAN DEFAULT FALSE,
  used_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  used_at     TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exams (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id    UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  title         TEXT NOT NULL,
  subject       TEXT,
  description   TEXT,
  instructions  TEXT,
  duration      INTEGER DEFAULT 60 CHECK (duration > 0),
  pass_score    INTEGER DEFAULT 50 CHECK (pass_score BETWEEN 0 AND 100),
  status        TEXT DEFAULT 'draft' CHECK (status IN ('draft','active','ended')),
  start_date    TIMESTAMPTZ,
  end_date      TIMESTAMPTZ,
  settings      JSONB DEFAULT '{}',
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id        UUID REFERENCES exams(id) ON DELETE CASCADE NOT NULL,
  type           TEXT NOT NULL CHECK (type IN ('mcq','short_answer','essay')),
  text           TEXT NOT NULL,
  options        JSONB,
  correct_answer TEXT,
  points         INTEGER DEFAULT 2 CHECK (points > 0),
  sample_answer  TEXT,
  diagram_url    TEXT,
  order_index    INTEGER DEFAULT 0,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id          UUID REFERENCES exams(id) ON DELETE CASCADE NOT NULL,
  student_id       UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  answers          JSONB DEFAULT '{}',
  score            INTEGER,
  score_percentage INTEGER CHECK (score_percentage BETWEEN 0 AND 100),
  status           TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','graded')),
  violation_count  INTEGER DEFAULT 0,
  manual_scores    JSONB DEFAULT '{}',
  essay_feedback   JSONB DEFAULT '{}',
  teacher_feedback TEXT,
  face_verified    BOOLEAN DEFAULT FALSE,
  started_at       TIMESTAMPTZ DEFAULT NOW(),
  submitted_at     TIMESTAMPTZ,
  graded_at        TIMESTAMPTZ,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(exam_id, student_id)
);

CREATE TABLE IF NOT EXISTS violations (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  submission_id  UUID REFERENCES submissions(id) ON DELETE CASCADE NOT NULL,
  type           TEXT NOT NULL,
  details        TEXT,
  screenshot_url TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  type        TEXT DEFAULT 'system',
  message     TEXT NOT NULL,
  data        JSONB DEFAULT '{}',
  read        BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_settings (
  id                INTEGER PRIMARY KEY DEFAULT 1,
  site_name         TEXT DEFAULT 'ExamsPro',
  tagline           TEXT DEFAULT 'Secure AI-Powered Examination Platform',
  hero_subtitle     TEXT,
  about_text        TEXT,
  contact_email     TEXT DEFAULT 'admin@examspro.com',
  contact_phone     TEXT,
  contact_website   TEXT,
  social_twitter    TEXT,
  social_linkedin   TEXT,
  admin_password    TEXT DEFAULT 'admin123',
  features          JSONB DEFAULT '{"proctoring":true,"ai_gen":true,"analytics":true,"pdf":true,"face_verify":true}',
  highlights        JSONB DEFAULT '[]',
  logo_url          TEXT,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS exam_sessions (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  submission_id  UUID REFERENCES submissions(id) ON DELETE CASCADE NOT NULL,
  student_id     UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  exam_id        UUID REFERENCES exams(id) ON DELETE CASCADE NOT NULL,
  status         TEXT DEFAULT 'active' CHECK (status IN ('active','idle','disconnected','submitted')),
  current_q      INTEGER DEFAULT 0,
  time_remaining INTEGER,
  last_heartbeat TIMESTAMPTZ DEFAULT NOW(),
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_logs (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email    TEXT,
  subject     TEXT,
  type        TEXT,
  status      TEXT DEFAULT 'pending',
  error       TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- INDEXES (critical for 1000+ concurrency)
-- ─────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_users_role         ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_code         ON users(access_code);
CREATE INDEX IF NOT EXISTS idx_users_pending      ON users(approved) WHERE approved = false;
CREATE INDEX IF NOT EXISTS idx_codes_code         ON access_codes(code);
CREATE INDEX IF NOT EXISTS idx_codes_unused       ON access_codes(used) WHERE used = false;
CREATE INDEX IF NOT EXISTS idx_exams_teacher      ON exams(teacher_id);
CREATE INDEX IF NOT EXISTS idx_exams_status       ON exams(status);
CREATE INDEX IF NOT EXISTS idx_exams_active       ON exams(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_questions_exam     ON questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_questions_order    ON questions(exam_id, order_index);
CREATE INDEX IF NOT EXISTS idx_subs_exam          ON submissions(exam_id);
CREATE INDEX IF NOT EXISTS idx_subs_student       ON submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_subs_status        ON submissions(status);
CREATE INDEX IF NOT EXISTS idx_subs_pair          ON submissions(exam_id, student_id);
CREATE INDEX IF NOT EXISTS idx_subs_inprogress    ON submissions(status) WHERE status = 'in_progress';
CREATE INDEX IF NOT EXISTS idx_viols_sub          ON violations(submission_id);
CREATE INDEX IF NOT EXISTS idx_viols_time         ON violations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_user         ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notif_unread       ON notifications(user_id, read) WHERE read = false;
CREATE INDEX IF NOT EXISTS idx_sessions_exam      ON exam_sessions(exam_id);
CREATE INDEX IF NOT EXISTS idx_sessions_student   ON exam_sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_sessions_heartbeat ON exam_sessions(last_heartbeat DESC);

-- ─────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- ─────────────────────────────────────────────
ALTER TABLE users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_codes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams         ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE violations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_logs    ENABLE ROW LEVEL SECURITY;

-- Users
CREATE POLICY "users_select" ON users FOR SELECT USING (true);
CREATE POLICY "users_insert" ON users FOR INSERT WITH CHECK (true);
CREATE POLICY "users_update" ON users FOR UPDATE USING (true);
CREATE POLICY "users_delete" ON users FOR DELETE USING (true);
-- Access codes
CREATE POLICY "codes_select" ON access_codes FOR SELECT USING (true);
CREATE POLICY "codes_insert" ON access_codes FOR INSERT WITH CHECK (true);
CREATE POLICY "codes_update" ON access_codes FOR UPDATE USING (true);
CREATE POLICY "codes_delete" ON access_codes FOR DELETE USING (true);
-- Exams
CREATE POLICY "exams_select" ON exams FOR SELECT USING (true);
CREATE POLICY "exams_insert" ON exams FOR INSERT WITH CHECK (true);
CREATE POLICY "exams_update" ON exams FOR UPDATE USING (true);
CREATE POLICY "exams_delete" ON exams FOR DELETE USING (true);
-- Questions
CREATE POLICY "questions_select" ON questions FOR SELECT USING (true);
CREATE POLICY "questions_insert" ON questions FOR INSERT WITH CHECK (true);
CREATE POLICY "questions_update" ON questions FOR UPDATE USING (true);
CREATE POLICY "questions_delete" ON questions FOR DELETE USING (true);
-- Submissions
CREATE POLICY "subs_select" ON submissions FOR SELECT USING (true);
CREATE POLICY "subs_insert" ON submissions FOR INSERT WITH CHECK (true);
CREATE POLICY "subs_update" ON submissions FOR UPDATE USING (true);
CREATE POLICY "subs_delete" ON submissions FOR DELETE USING (true);
-- Violations
CREATE POLICY "viols_select" ON violations FOR SELECT USING (true);
CREATE POLICY "viols_insert" ON violations FOR INSERT WITH CHECK (true);
CREATE POLICY "viols_delete" ON violations FOR DELETE USING (true);
-- Notifications
CREATE POLICY "notif_select" ON notifications FOR SELECT USING (true);
CREATE POLICY "notif_insert" ON notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "notif_update" ON notifications FOR UPDATE USING (true);
CREATE POLICY "notif_delete" ON notifications FOR DELETE USING (true);
-- Settings
CREATE POLICY "settings_select" ON site_settings FOR SELECT USING (true);
CREATE POLICY "settings_update" ON site_settings FOR UPDATE USING (true);
-- Sessions
CREATE POLICY "sessions_all" ON exam_sessions FOR ALL USING (true) WITH CHECK (true);
-- Email logs
CREATE POLICY "emaillogs_all" ON email_logs FOR ALL USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────
-- STORAGE BUCKETS
-- ─────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('profiles','profiles',true,5242880,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('submissions','submissions',false,10485760,ARRAY['image/jpeg','image/png','application/pdf'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('verification','verification',false,5242880,ARRAY['image/jpeg','image/png'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documents','documents',false,20971520,ARRAY['application/pdf','image/jpeg','image/png'])
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "profiles_read"   ON storage.objects FOR SELECT USING (bucket_id='profiles');
CREATE POLICY "profiles_upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id='profiles');
CREATE POLICY "profiles_update" ON storage.objects FOR UPDATE USING (bucket_id='profiles');
CREATE POLICY "subs_storage"    ON storage.objects FOR ALL USING (bucket_id='submissions') WITH CHECK (bucket_id='submissions');
CREATE POLICY "verif_storage"   ON storage.objects FOR ALL USING (bucket_id='verification') WITH CHECK (bucket_id='verification');
CREATE POLICY "docs_storage"    ON storage.objects FOR ALL USING (bucket_id='documents') WITH CHECK (bucket_id='documents');

-- ─────────────────────────────────────────────
-- REALTIME (enable for live updates)
-- ─────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE submissions;
ALTER PUBLICATION supabase_realtime ADD TABLE exam_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE violations;
ALTER PUBLICATION supabase_realtime ADD TABLE exams;

-- ─────────────────────────────────────────────
-- TRIGGERS
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated ON users;
DROP TRIGGER IF EXISTS trg_exams_updated ON exams;
CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_exams_updated BEFORE UPDATE ON exams FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- NOTE: Connection Pooling for 1000+ users
-- Go to: Supabase Dashboard > Settings > Database > Connection Pooling
-- Mode: Transaction  |  Pool size: 15 (handles 1000+ with pgBouncer)
-- Use the POOLER connection string in production environments
-- ─────────────────────────────────────────────
