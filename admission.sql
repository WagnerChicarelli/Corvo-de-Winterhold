CREATE TABLE IF NOT EXISTS public.corvo_admissoes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 guild_id text NOT NULL, user_id text NOT NULL, character_id uuid NOT NULL,
 joined_at bigint NOT NULL, profile jsonb NOT NULL, avatar text,
 initial_role text NOT NULL CHECK (initial_role IN ('Visitante','Ouvinte')),
 created_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved_listener','approved_student','rejected','cancelled')),
 admin_channel text NOT NULL, admin_message text,
 reviewer text, reviewed_at timestamptz, rejection_reason text, cancellation_reason text,
 intent text CHECK(intent IN ('approved_listener','approved_student')),
 updated_card boolean NOT NULL DEFAULT false, result_message text,
 defer_grade boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS corvo_one_admission ON public.corvo_admissoes(guild_id,user_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS corvo_admission_player ON public.corvo_admissoes(guild_id,user_id,created_at);
ALTER TABLE public.corvo_admissoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corvo_admissoes FROM PUBLIC, anon, authenticated;
ALTER TABLE corvo.registration_config ADD COLUMN IF NOT EXISTS admission_panel text;
