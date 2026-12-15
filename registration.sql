CREATE SCHEMA IF NOT EXISTS corvo;
CREATE TABLE IF NOT EXISTS corvo.registration_config (
 guild_id text PRIMARY KEY, role_id text, entry_id text, archive_id text, panel_id text
);
CREATE TABLE IF NOT EXISTS corvo.characters (
 guild_id text NOT NULL, user_id text NOT NULL, data jsonb NOT NULL,
 stage text NOT NULL CHECK(stage IN ('draft','saved','named','published','done')),
 message_id text, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(guild_id,user_id),
 CHECK(stage NOT IN ('published','done') OR message_id IS NOT NULL)
);
ALTER TABLE corvo.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE corvo.registration_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON corvo.characters,corvo.registration_config FROM PUBLIC, anon, authenticated;
ALTER TABLE corvo.registration_config ADD COLUMN IF NOT EXISTS council_id text;
ALTER TABLE corvo.characters ADD COLUMN IF NOT EXISTS council_message_id text;

CREATE TABLE IF NOT EXISTS corvo.registration_dm (
 guild_id text NOT NULL, user_id text NOT NULL, joined_at bigint,
 answers jsonb NOT NULL DEFAULT '{}', last_id bigint NOT NULL DEFAULT 0,
 active boolean NOT NULL DEFAULT false, PRIMARY KEY(guild_id,user_id)
);
ALTER TABLE corvo.registration_dm ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON corvo.registration_dm FROM PUBLIC, anon, authenticated;
ALTER TABLE corvo.registration_config ADD COLUMN IF NOT EXISTS dm_since timestamptz DEFAULT now();
