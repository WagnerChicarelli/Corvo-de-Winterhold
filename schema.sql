BEGIN;
CREATE SCHEMA IF NOT EXISTS corvo;
REVOKE ALL ON SCHEMA corvo FROM PUBLIC;
CREATE TABLE IF NOT EXISTS corvo.guild_config (
 guild_id text PRIMARY KEY, settings jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS corvo.members (
 guild_id text NOT NULL REFERENCES corvo.guild_config(guild_id), discord_id text NOT NULL, character_name text NOT NULL,
 institutional_role text NOT NULL CHECK (institutional_role IN ('Ouvinte','Estudante','Pesquisador','Professor','Conselheiro','Arquimago')),
 academic_grade text CHECK (academic_grade IN ('Novato','Aprendiz','Adepto','Especialista','Mestre')),
 school text CHECK (school IN ('Destruição','Conjuração','Restauração','Ilusão','Alteração')),
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(guild_id,discord_id,character_name),
 CHECK (institutional_role <> 'Ouvinte' OR academic_grade IS NULL)
);
CREATE TABLE IF NOT EXISTS corvo.requests (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, guild_id text NOT NULL REFERENCES corvo.guild_config(guild_id),
 discord_id text NOT NULL, kind text NOT NULL, payload jsonb NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','closed')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_by text, reviewed_at timestamptz
);
CREATE TABLE IF NOT EXISTS corvo.audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, guild_id text NOT NULL REFERENCES corvo.guild_config(guild_id),
 actor_id text NOT NULL, action text NOT NULL, reason text NOT NULL CHECK(length(trim(reason))>0),
 details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE corvo.guild_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE corvo.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE corvo.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE corvo.audit ENABLE ROW LEVEL SECURITY;
COMMIT;
