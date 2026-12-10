-- daxSites PostgreSQL Schema Reference
-- Managed via Drizzle ORM in src/db/schema.ts

CREATE TABLE IF NOT EXISTS "users" (
  "id" serial PRIMARY KEY NOT NULL,
  "uid" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "password_hash" text,
  "role" text DEFAULT 'user' NOT NULL,
  "email_verified" boolean DEFAULT false NOT NULL,
  "verification_token" text,
  "reset_token" text,
  "reset_token_expires_at" timestamp,
  "plan_slug" text DEFAULT 'starter' NOT NULL,
  "billing_cycle" text DEFAULT 'monthly' NOT NULL,
  "subscription_status" text DEFAULT 'active' NOT NULL,
  "monthly_usage_count" integer DEFAULT 0 NOT NULL,
  "usage_reset_at" timestamp DEFAULT now(),
  "renewal_date" timestamp,
  "avatar_url" text,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "plans" (
  "id" serial PRIMARY KEY NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "tagline" text NOT NULL,
  "monthly_price_cents" integer NOT NULL,
  "annual_monthly_price_cents" integer NOT NULL,
  "monthly_limit" integer NOT NULL,
  "history_retention_days" integer NOT NULL,
  "allowed_tools_json" text NOT NULL,
  "features_json" text NOT NULL,
  "is_recommended" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id"),
  "plan_slug" text NOT NULL,
  "billing_cycle" text NOT NULL,
  "provider" text NOT NULL,
  "external_subscription_id" text,
  "status" text NOT NULL,
  "current_period_start" timestamp DEFAULT now(),
  "current_period_end" timestamp,
  "cancel_at_period_end" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id"),
  "subscription_id" integer REFERENCES "subscriptions"("id"),
  "provider" text NOT NULL,
  "external_payment_id" text UNIQUE,
  "plan_slug" text NOT NULL,
  "billing_cycle" text NOT NULL,
  "amount_cents" integer NOT NULL,
  "currency" text DEFAULT 'BRL' NOT NULL,
  "status" text NOT NULL,
  "checkout_url" text,
  "webhook_verified" boolean DEFAULT false NOT NULL,
  "raw_event_type" text,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "ai_generations" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id"),
  "tool" text NOT NULL,
  "category" text,
  "detail_level" text DEFAULT 'balanced' NOT NULL,
  "title" text NOT NULL,
  "input_text" text NOT NULL,
  "output_text" text NOT NULL,
  "analysis_json" text,
  "score" integer,
  "model_used" text NOT NULL,
  "is_favorite" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "projects" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id"),
  "title" text NOT NULL,
  "category" text NOT NULL,
  "tool" text NOT NULL,
  "prompt_content" text NOT NULL,
  "notes" text,
  "is_pinned" boolean DEFAULT false NOT NULL,
  "is_favorite" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "prompt_library" (
  "id" serial PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "category" text NOT NULL,
  "min_plan" text DEFAULT 'starter' NOT NULL,
  "description" text NOT NULL,
  "prompt_template" text NOT NULL,
  "created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" serial PRIMARY KEY NOT NULL,
  "key" text NOT NULL UNIQUE,
  "value" text NOT NULL,
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "system_errors" (
  "id" serial PRIMARY KEY NOT NULL,
  "source" text NOT NULL,
  "message" text NOT NULL,
  "status_code" integer,
  "user_id" integer,
  "created_at" timestamp DEFAULT now()
);
