CREATE TABLE IF NOT EXISTS public.corvo_idiomas (
 guild_id text NOT NULL, discord_user_id text NOT NULL,
 locale text CHECK(locale IN ('pt-BR','es')), criado_em timestamptz NOT NULL DEFAULT now(),
 atualizado_em timestamptz NOT NULL DEFAULT now(), alterado_por text NOT NULL,
 entrada bigint, pendente boolean NOT NULL DEFAULT true,
 PRIMARY KEY(guild_id,discord_user_id)
);
CREATE TABLE IF NOT EXISTS public.corvo_idiomas_config (
 guild_id text PRIMARY KEY, portugues text NOT NULL, espanhol text NOT NULL, mensagem text
);
ALTER TABLE public.corvo_idiomas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corvo_idiomas_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.corvo_idiomas,public.corvo_idiomas_config FROM PUBLIC,anon,authenticated;
