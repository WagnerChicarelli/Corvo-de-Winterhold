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
CREATE TABLE IF NOT EXISTS corvo.registration_invites (
 guild_id text NOT NULL, user_id text NOT NULL, joined_at bigint NOT NULL, PRIMARY KEY(guild_id,user_id)
);
ALTER TABLE corvo.registration_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON corvo.registration_invites FROM PUBLIC, anon, authenticated;
ALTER TABLE corvo.registration_config ADD COLUMN IF NOT EXISTS dm_since timestamptz DEFAULT now();

CREATE TABLE IF NOT EXISTS corvo.pre_entry (
 guild_id text NOT NULL, user_id text NOT NULL, channel_id text NOT NULL,
 prior_allow text NOT NULL, prior_deny text NOT NULL,
 PRIMARY KEY(guild_id,user_id,channel_id)
);
ALTER TABLE corvo.pre_entry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON corvo.pre_entry FROM PUBLIC, anon, authenticated;
