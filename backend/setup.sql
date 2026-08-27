-- =============================================================
-- AI Resume Coach — PostgreSQL Setup
-- Run: psql -U postgres -d ai_resume_coach -f setup.sql
-- =============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ─────────────────────────────────────────
-- ENUMS
-- ─────────────────────────────────────────

CREATE TYPE "EmailTokenType"    AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');
CREATE TYPE "AnalysisStatus"    AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "MatchStatus"       AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'PAST_DUE', 'CANCELED', 'TRIALING', 'PAUSED');
CREATE TYPE "InvoiceStatus"     AS ENUM ('DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE');

-- ─────────────────────────────────────────
-- TRIGGER FUNCTION
-- ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updatedAt" = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ─────────────────────────────────────────
-- TABLES
-- ─────────────────────────────────────────

CREATE TABLE users (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT          NOT NULL UNIQUE,
  "passwordHash"  TEXT          NOT NULL,
  "googleId"      TEXT          UNIQUE,
  "emailVerified" BOOLEAN       NOT NULL DEFAULT FALSE,
  "deletedAt"     TIMESTAMPTZ,
  "createdAt"     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  "updatedAt"     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_users_email ON users (email);
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE profiles (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"      UUID        NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  "fullName"    TEXT        NOT NULL,
  "avatarUrl"   TEXT,
  headline      TEXT,
  "linkedinUrl" TEXT,
  "updatedAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE email_tokens (
  id          UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"    UUID             NOT NULL,
  token       TEXT             NOT NULL UNIQUE,
  type        "EmailTokenType" NOT NULL,
  "expiresAt" TIMESTAMPTZ      NOT NULL,
  "usedAt"    TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_email_tokens_token   ON email_tokens (token);
CREATE INDEX idx_email_tokens_user_id ON email_tokens ("userId");

-- ─────────────────────────────────────────

CREATE TABLE refresh_tokens (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"      UUID        NOT NULL,
  "tokenHash"   TEXT        NOT NULL UNIQUE,
  "expiresAt"   TIMESTAMPTZ NOT NULL,
  "revokedAt"   TIMESTAMPTZ,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_refresh_tokens_user_id    ON refresh_tokens ("userId");
CREATE INDEX idx_refresh_tokens_token_hash ON refresh_tokens ("tokenHash");

-- ─────────────────────────────────────────

CREATE TABLE plans (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT        NOT NULL UNIQUE,
  "priceMonthly"  INT         NOT NULL,
  "priceYearly"   INT         NOT NULL,
  "resumeLimit"   INT         NOT NULL,
  "aiCredits"     INT         NOT NULL,
  "storageBytes"  BIGINT      NOT NULL,
  "isActive"      BOOLEAN     NOT NULL DEFAULT TRUE,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─────────────────────────────────────────

CREATE TABLE subscriptions (
  id                   UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"             UUID                 NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  "planId"             UUID                 NOT NULL REFERENCES plans (id),
  status               "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
  "creditsUsed"        INT                  NOT NULL DEFAULT 0,
  "currentPeriodStart" TIMESTAMPTZ          NOT NULL,
  "currentPeriodEnd"   TIMESTAMPTZ          NOT NULL,
  "cancelAtPeriodEnd"  BOOLEAN              NOT NULL DEFAULT FALSE,
  "stripeSubId"        TEXT                 UNIQUE,
  "stripeCustomerId"   TEXT,
  "createdAt"          TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
  "updatedAt"          TIMESTAMPTZ          NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_subscriptions_user_id      ON subscriptions ("userId");
CREATE INDEX idx_subscriptions_stripe_sub_id ON subscriptions ("stripeSubId");
CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE invoices (
  id               UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  "subscriptionId" UUID            NOT NULL REFERENCES subscriptions (id) ON DELETE CASCADE,
  "amountCents"    INT             NOT NULL,
  currency         TEXT            NOT NULL DEFAULT 'usd',
  status           "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  "stripeInvoiceId" TEXT           UNIQUE,
  "paidAt"         TIMESTAMPTZ,
  "createdAt"      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_invoices_subscription_id ON invoices ("subscriptionId");

-- ─────────────────────────────────────────

CREATE TABLE resumes (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title       TEXT        NOT NULL,
  "isActive"  BOOLEAN     NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_resumes_user_id ON resumes ("userId");
CREATE TRIGGER trg_resumes_updated_at
  BEFORE UPDATE ON resumes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE resume_versions (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "resumeId"      UUID        NOT NULL REFERENCES resumes (id) ON DELETE CASCADE,
  "versionNumber" INT         NOT NULL,
  "storageKey"    TEXT        NOT NULL,
  "fileSize"      INT         NOT NULL,
  "mimeType"      TEXT        NOT NULL,
  "parsedText"    TEXT,
  "createdAt"     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("resumeId", "versionNumber")
);
CREATE INDEX idx_resume_versions_resume_id ON resume_versions ("resumeId");

-- ─────────────────────────────────────────

CREATE TABLE ai_analyses (
  id             UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  "versionId"    UUID             NOT NULL REFERENCES resume_versions (id) ON DELETE CASCADE,
  status         "AnalysisStatus" NOT NULL DEFAULT 'PENDING',
  "modelUsed"    TEXT,
  "scoreOverall" INT,
  "skillsFound"  TEXT[]           NOT NULL DEFAULT '{}',
  gaps           TEXT[]           NOT NULL DEFAULT '{}',
  suggestions    JSONB,
  "tokensUsed"   INT,
  "latencyMs"    INT,
  "errorMessage" TEXT,
  "createdAt"    TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
  "updatedAt"    TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ai_analyses_version_id ON ai_analyses ("versionId");
CREATE TRIGGER trg_ai_analyses_updated_at
  BEFORE UPDATE ON ai_analyses
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE job_descriptions (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"       UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title          TEXT        NOT NULL,
  company        TEXT,
  "rawText"      TEXT        NOT NULL,
  "parsedSkills" TEXT[]      NOT NULL DEFAULT '{}',
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_job_descriptions_user_id ON job_descriptions ("userId");

-- ─────────────────────────────────────────

CREATE TABLE match_scores (
  id             UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  "versionId"    UUID          NOT NULL REFERENCES resume_versions (id) ON DELETE CASCADE,
  "jobDescId"    UUID          NOT NULL REFERENCES job_descriptions (id) ON DELETE CASCADE,
  status         "MatchStatus" NOT NULL DEFAULT 'PENDING',
  score          INT,
  breakdown      JSONB,
  suggestions    JSONB,
  "errorMessage" TEXT,
  "createdAt"    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  "updatedAt"    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  UNIQUE ("versionId", "jobDescId")
);
CREATE INDEX idx_match_scores_version_id ON match_scores ("versionId");
CREATE INDEX idx_match_scores_job_desc_id ON match_scores ("jobDescId");
CREATE TRIGGER trg_match_scores_updated_at
  BEFORE UPDATE ON match_scores
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────

CREATE TABLE audit_logs (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId"    UUID        REFERENCES users (id) ON DELETE SET NULL,
  action      TEXT        NOT NULL,
  entity      TEXT,
  "entityId"  TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  metadata    JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_user_id    ON audit_logs ("userId");
CREATE INDEX idx_audit_logs_action     ON audit_logs (action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs ("createdAt");

-- ─────────────────────────────────────────
-- SEED: PLANS
-- ─────────────────────────────────────────

INSERT INTO plans (name, "priceMonthly", "priceYearly", "resumeLimit", "aiCredits", "storageBytes")
VALUES
  ('free',       0,    0,    3,  10,  52428800),
  ('pro',        999,  9990, 20, 100, 524288000),
  ('enterprise', 2999, 29990, -1, 500, 5368709120)
ON CONFLICT (name) DO NOTHING;
