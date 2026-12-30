-- ============================================================================
-- MediPath AI — PostgreSQL / Supabase Database Schema (v2.0 - Đã chuẩn hóa)
-- Nguồn chuẩn duy nhất cho toàn bộ dự án (thay thế bản nháp cũ trong project_plan.md)
-- Đã vá lỗi:
--   1. Gắn khóa ngoại episode_id NOT NULL vào triage_sessions
--   2. Thêm bảng doctors để định danh và phân quyền bác sĩ
--   3. Thêm health_profile_snapshot & suspected_conditions vào assessments
--   4. Thêm bảng follow_up_logs cho vòng lặp tái đánh giá sau dùng OTC
--   5. Đổi is_present thành ENUM symptom_presence (present | absent | unknown)
-- ============================================================================

-- PostgreSQL 17 provides gen_random_uuid() directly.

-- 1. ENUM TYPES
DO $$ BEGIN
  CREATE TYPE session_status AS ENUM ('collecting', 'classified', 'escalated', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE sender_type AS ENUM ('user', 'assistant', 'system');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE care_level AS ENUM ('self_care', 'pharmacist', 'doctor', 'emergency');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE action_type AS ENUM (
    'self_care_guide',
    'otc_suggestion',
    'pharmacy_connect',
    'doctor_booking',
    'emergency_alert'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE action_status AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE episode_status AS ENUM ('open', 'monitoring', 'escalated', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE symptom_presence AS ENUM ('present', 'absent', 'unknown');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE review_status AS ENUM ('pending', 'in_review', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE review_decision AS ENUM ('agree_ai', 'upgrade_risk', 'downgrade_risk', 'need_in_person');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. USERS & HEALTH PROFILES (Quan hệ 1-1 ở bản MVP)
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name       TEXT NOT NULL,
  phone           TEXT UNIQUE,
  date_of_birth   DATE,
  sex             TEXT CHECK (sex IN ('male', 'female', 'other')),
  consent_at      TIMESTAMPTZ,
  consent_version TEXT DEFAULT 'v1.0',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS health_profiles (
  user_id             UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chronic_conditions  JSONB NOT NULL DEFAULT '[]'::jsonb,
  allergies           JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_medications JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_pregnant         BOOLEAN DEFAULT false,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. EPISODES (Gom nhóm một đợt bệnh xuyên suốt nhiều phiên tái khám)
CREATE TABLE IF NOT EXISTS episodes (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  chief_complaint TEXT NOT NULL,
  status          episode_status NOT NULL DEFAULT 'open',
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (closed_at IS NULL OR closed_at >= started_at)
);

-- 4. TRIAGE SESSIONS (ĐÃ VÁ: gắn chặt với episode_id)
CREATE TABLE IF NOT EXISTS triage_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id  UUID NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  status      session_status NOT NULL DEFAULT 'collecting',
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at   TIMESTAMPTZ,
  CHECK (closed_at IS NULL OR closed_at >= started_at)
);

-- 5. MESSAGES & SYMPTOMS (Truy vết triệu chứng tới từng tin nhắn)
CREATE TABLE IF NOT EXISTS messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  UUID NOT NULL REFERENCES triage_sessions(id) ON DELETE CASCADE,
  sender      sender_type NOT NULL,
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS symptoms (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        UUID NOT NULL REFERENCES triage_sessions(id) ON DELETE CASCADE,
  source_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  name              TEXT NOT NULL,
  symptom_code      TEXT, -- Chuẩn hóa theo mã nội bộ / ICD-10 nếu có
  presence          symptom_presence NOT NULL DEFAULT 'present',
  severity          SMALLINT CHECK (severity BETWEEN 1 AND 10),
  onset_at          TIMESTAMPTZ,
  details           JSONB NOT NULL DEFAULT '{}'::jsonb,
  recorded_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (presence = 'present' OR severity IS NULL)
);

-- 6. PROTOCOLS & ASSESSMENTS (Quản trị phiên bản tri thức & đánh giá AI)
CREATE TABLE IF NOT EXISTS protocols (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL,
  version     INT NOT NULL,
  rules       JSONB NOT NULL,
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  UNIQUE (code, version)
);

CREATE TABLE IF NOT EXISTS assessments (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id              UUID NOT NULL REFERENCES triage_sessions(id) ON DELETE CASCADE,
  seq                     INT NOT NULL,
  protocol_id             UUID REFERENCES protocols(id),
  care_level              care_level NOT NULL,
  red_flags               JSONB NOT NULL DEFAULT '[]'::jsonb,
  suspected_conditions    JSONB NOT NULL DEFAULT '[]'::jsonb,
  health_profile_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  reasoning               TEXT,
  doctor_handoff_summary  JSONB,
  model_version           TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, seq)
);

-- 7. PROVIDERS & DOCTORS (Cơ sở y tế & Bác sĩ địa phương)
CREATE TABLE IF NOT EXISTS providers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type          TEXT NOT NULL CHECK (type IN ('pharmacy', 'clinic', 'hospital')),
  name          TEXT NOT NULL,
  address       TEXT,
  phone         TEXT,
  latitude      NUMERIC(9, 6),
  longitude     NUMERIC(9, 6),
  has_emergency BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS doctors (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID REFERENCES providers(id) ON DELETE SET NULL,
  full_name   TEXT NOT NULL,
  specialty   TEXT NOT NULL,
  license_no  TEXT UNIQUE,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. CARE ACTIONS & FOLLOW-UP LOGS (Lộ trình chăm sóc, thuốc OTC & tái đánh giá)
CREATE TABLE IF NOT EXISTS care_actions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id   UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  type            action_type NOT NULL,
  status          action_status NOT NULL DEFAULT 'pending',
  provider_id     UUID REFERENCES providers(id) ON DELETE SET NULL,
  instructions    TEXT,
  otc_medications JSONB NOT NULL DEFAULT '[]'::jsonb,
  expected_end_at TIMESTAMPTZ,
  scheduled_at    TIMESTAMPTZ,
  follow_up_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (type <> 'emergency_alert' OR follow_up_at IS NULL)
);

CREATE TABLE IF NOT EXISTS follow_up_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  episode_id      UUID NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  session_id      UUID NOT NULL REFERENCES triage_sessions(id) ON DELETE CASCADE,
  care_action_id  UUID REFERENCES care_actions(id) ON DELETE SET NULL,
  medication_used JSONB NOT NULL DEFAULT '[]'::jsonb,
  improved        BOOLEAN NOT NULL,
  new_symptoms    TEXT,
  note            TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. DOCTOR REVIEWS (Cho phép chuyển tuyến / nhiều bác sĩ xem xét)
CREATE TABLE IF NOT EXISTS doctor_reviews (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id    UUID NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  doctor_id        UUID REFERENCES doctors(id) ON DELETE SET NULL,
  status           review_status NOT NULL DEFAULT 'pending',
  decision         review_decision,
  final_care_level care_level,
  note             TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  replied_at       TIMESTAMPTZ,
  CHECK (replied_at IS NULL OR replied_at >= created_at)
);

-- 10. RECORD SHARES (Chia sẻ hồ sơ an toàn khi khám ở nơi khác)
CREATE TABLE IF NOT EXISTS record_shares (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id     UUID REFERENCES episodes(id) ON DELETE CASCADE,
  scope          TEXT NOT NULL DEFAULT 'single_episode'
                 CHECK (scope IN ('single_episode', 'full_summary')),
  token_hash     TEXT NOT NULL UNIQUE,
  expires_at     TIMESTAMPTZ NOT NULL,
  revoked_at     TIMESTAMPTZ,
  last_viewed_at TIMESTAMPTZ,
  view_count     INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (scope = 'full_summary' OR episode_id IS NOT NULL)
);

-- 11. INDEXES TỐI ƯU TRUY VẤN
CREATE INDEX IF NOT EXISTS idx_episodes_user ON episodes(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_episode ON triage_sessions(episode_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_symptoms_session ON symptoms(session_id);
CREATE INDEX IF NOT EXISTS idx_assessments_session ON assessments(session_id, seq DESC);
CREATE INDEX IF NOT EXISTS idx_doctor_reviews_status ON doctor_reviews(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_record_shares_token ON record_shares(token_hash);
