ALTER TABLE corvo.characters ADD COLUMN IF NOT EXISTS character_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS corvo_character_identity ON corvo.characters(character_id);
CREATE TABLE IF NOT EXISTS corvo.character_sessions (
 guild_id text NOT NULL,user_id text NOT NULL,joined_at bigint NOT NULL,
 epoch uuid NOT NULL DEFAULT gen_random_uuid(),PRIMARY KEY(guild_id,user_id)
);
CREATE TABLE IF NOT EXISTS public.corvo_pd (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),guild_id text NOT NULL,discord_user_id text NOT NULL,
 personagem_id_anterior uuid NOT NULL UNIQUE,nome_personagem text NOT NULL,raca text NOT NULL,
 motivo text NOT NULL,responsavel_discord_id text NOT NULL,criado_em timestamptz NOT NULL DEFAULT now(),
 audit_message_id text
);
CREATE TABLE IF NOT EXISTS corvo.character_cleanup (
 character_id uuid PRIMARY KEY,guild_id text NOT NULL,user_id text NOT NULL,
 archive_id text NOT NULL,council_id text NOT NULL,message_id text,council_message_id text,
 reset_epoch uuid,search_missing boolean NOT NULL DEFAULT false
);
ALTER TABLE corvo.character_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE corvo.character_cleanup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corvo_pd ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON corvo.character_sessions,corvo.character_cleanup,public.corvo_pd FROM PUBLIC,anon,authenticated;

ALTER TABLE corvo.character_sessions ADD COLUMN IF NOT EXISTS held_roles text[];
ALTER TABLE corvo.registration_config ADD COLUMN IF NOT EXISTS holds_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE corvo.character_sessions ADD COLUMN IF NOT EXISTS timeout_role boolean NOT NULL DEFAULT false;
